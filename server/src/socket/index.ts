import { Server as HttpServer } from 'http';
import { Server, Socket } from 'socket.io';
import jwt from 'jsonwebtoken';
import { config } from '../config/index.js';
import { logger } from '../utils/logger.js';
import { Session } from '../models/Session.js';
import { getRedisClient, getRedisSubscriber } from '../config/redis.js';

interface AuthenticatedSocket extends Socket {
  userId?: string;
  email?: string;
  sessionId?: string;
}

interface JwtPayload {
  sub: string;
  email: string;
  role: string;
}

interface CursorPosition {
  line: number;
  column: number;
}

interface EditorOperation {
  type: 'insert' | 'delete' | 'replace';
  position: { line: number; column: number };
  text?: string;
  length?: number;
}

let io: Server;

export function initializeSocket(server: HttpServer): Server {
  io = new Server(server, {
    cors: {
      origin: config.corsOrigin,
      methods: ['GET', 'POST'],
      credentials: true,
    },
    pingTimeout: 60000,
    pingInterval: 25000,
  });

  // Authentication middleware
  io.use(async (socket: AuthenticatedSocket, next) => {
    try {
      const token = socket.handshake.auth.token;

      if (!token) {
        return next(new Error('Authentication required'));
      }

      const decoded = jwt.verify(token, config.jwtSecret) as JwtPayload;
      socket.userId = decoded.sub;
      socket.email = decoded.email;

      next();
    } catch (error) {
      logger.error('Socket auth error:', error);
      next(new Error('Invalid token'));
    }
  });

  io.on('connection', (socket: AuthenticatedSocket) => {
    logger.info(`Socket connected: ${socket.id} (user: ${socket.email})`);

    // Join session room
    socket.on('session:join', async (data: { sessionId: string }) => {
      try {
        const { sessionId } = data;

        const session = await Session.findById(sessionId);
        if (!session) {
          socket.emit('error', { message: 'Session not found' });
          return;
        }

        // Verify user is part of session
        const isHost = session.hostUserId.toString() === socket.userId;
        const isGuest = session.guestUserId?.toString() === socket.userId;

        if (!isHost && !isGuest) {
          socket.emit('error', { message: 'Not authorized for this session' });
          return;
        }

        // Join room
        socket.join(`session:${sessionId}`);
        socket.sessionId = sessionId;

        // Store presence in Redis
        const redis = getRedisClient();
        await redis.hset(
          `session:${sessionId}:presence`,
          socket.userId!,
          JSON.stringify({
            socketId: socket.id,
            email: socket.email,
            role: isHost ? 'host' : 'guest',
            joinedAt: new Date().toISOString(),
          })
        );
        await redis.expire(`session:${sessionId}:presence`, 3600); // 1 hour TTL

        // Notify others
        socket.to(`session:${sessionId}`).emit('user:joined', {
          userId: socket.userId,
          email: socket.email,
          role: isHost ? 'host' : 'guest',
        });

        // Send current presence list
        const presenceData = await redis.hgetall(`session:${sessionId}:presence`);
        const presence = Object.entries(presenceData).map(([id, data]) => ({
          userId: id,
          ...JSON.parse(data),
        }));

        socket.emit('session:state', {
          sessionId,
          files: session.files,
          presence,
          state: session.state,
        });

        logger.info(`User ${socket.email} joined session ${sessionId}`);
      } catch (error) {
        logger.error('Error joining session:', error);
        socket.emit('error', { message: 'Failed to join session' });
      }
    });

    // Leave session
    socket.on('session:leave', async () => {
      if (socket.sessionId) {
        await handleLeaveSession(socket);
      }
    });

    // Editor operations (OT/CRDT sync)
    socket.on(
      'editor:operation',
      async (data: { fileId: string; operation: EditorOperation }) => {
        if (!socket.sessionId) return;

        // Broadcast to other participants
        socket.to(`session:${socket.sessionId}`).emit('editor:operation', {
          userId: socket.userId,
          ...data,
        });

        // Optionally store operation for replay
        const redis = getRedisClient();
        await redis.rpush(
          `session:${socket.sessionId}:ops`,
          JSON.stringify({
            userId: socket.userId,
            timestamp: Date.now(),
            ...data,
          })
        );
      }
    );

    // Cursor position update
    socket.on(
      'editor:cursor',
      (data: { fileId: string; position: CursorPosition }) => {
        if (!socket.sessionId) return;

        socket.to(`session:${socket.sessionId}`).emit('editor:cursor', {
          userId: socket.userId,
          ...data,
        });
      }
    );

    // Selection update
    socket.on(
      'editor:selection',
      (data: { fileId: string; start: CursorPosition; end: CursorPosition }) => {
        if (!socket.sessionId) return;

        socket.to(`session:${socket.sessionId}`).emit('editor:selection', {
          userId: socket.userId,
          ...data,
        });
      }
    );

    // File save (snapshot)
    socket.on(
      'editor:save',
      async (data: { fileId: string; content: string }) => {
        if (!socket.sessionId) return;

        try {
          await Session.updateOne(
            { _id: socket.sessionId, 'files.path': data.fileId },
            { $set: { 'files.$.content': data.content } }
          );

          socket.to(`session:${socket.sessionId}`).emit('editor:saved', {
            fileId: data.fileId,
            savedBy: socket.userId,
          });
        } catch (error) {
          logger.error('Error saving file:', error);
        }
      }
    );

    // WebRTC signaling
    socket.on('rtc:offer', (data: { targetUserId: string; offer: RTCSessionDescriptionInit }) => {
      const targetSocket = getSocketByUserId(data.targetUserId, socket.sessionId!);
      if (targetSocket) {
        targetSocket.emit('rtc:offer', {
          fromUserId: socket.userId,
          offer: data.offer,
        });
      }
    });

    socket.on('rtc:answer', (data: { targetUserId: string; answer: RTCSessionDescriptionInit }) => {
      const targetSocket = getSocketByUserId(data.targetUserId, socket.sessionId!);
      if (targetSocket) {
        targetSocket.emit('rtc:answer', {
          fromUserId: socket.userId,
          answer: data.answer,
        });
      }
    });

    socket.on('rtc:ice-candidate', (data: { targetUserId: string; candidate: RTCIceCandidateInit }) => {
      const targetSocket = getSocketByUserId(data.targetUserId, socket.sessionId!);
      if (targetSocket) {
        targetSocket.emit('rtc:ice-candidate', {
          fromUserId: socket.userId,
          candidate: data.candidate,
        });
      }
    });

    // Chat messages
    socket.on('chat:message', (data: { message: string }) => {
      if (!socket.sessionId) return;

      io.to(`session:${socket.sessionId}`).emit('chat:message', {
        userId: socket.userId,
        email: socket.email,
        message: data.message,
        timestamp: new Date().toISOString(),
      });
    });

    // Typing indicator
    socket.on('chat:typing', (data: { isTyping: boolean }) => {
      if (!socket.sessionId) return;

      socket.to(`session:${socket.sessionId}`).emit('chat:typing', {
        userId: socket.userId,
        isTyping: data.isTyping,
      });
    });

    // Disconnect handling
    socket.on('disconnect', async () => {
      logger.info(`Socket disconnected: ${socket.id}`);
      if (socket.sessionId) {
        await handleLeaveSession(socket);
      }
    });
  });

  // Subscribe to Redis for cross-instance events
  setupRedisSubscriptions();

  return io;
}

async function handleLeaveSession(socket: AuthenticatedSocket): Promise<void> {
  const sessionId = socket.sessionId!;

  // Remove from presence
  const redis = getRedisClient();
  await redis.hdel(`session:${sessionId}:presence`, socket.userId!);

  // Notify others
  socket.to(`session:${sessionId}`).emit('user:left', {
    userId: socket.userId,
  });

  socket.leave(`session:${sessionId}`);
  socket.sessionId = undefined;

  logger.info(`User ${socket.email} left session ${sessionId}`);
}

function getSocketByUserId(
  userId: string,
  sessionId: string
): AuthenticatedSocket | undefined {
  const room = io.sockets.adapter.rooms.get(`session:${sessionId}`);
  if (!room) return undefined;

  for (const socketId of room) {
    const socket = io.sockets.sockets.get(socketId) as AuthenticatedSocket;
    if (socket?.userId === userId) {
      return socket;
    }
  }
  return undefined;
}

async function setupRedisSubscriptions(): Promise<void> {
  try {
    const subscriber = await getRedisSubscriber();

    subscriber.psubscribe('session:*:state');

    subscriber.on('pmessage', (_pattern, channel, message) => {
      const match = channel.match(/session:(.+):state/);
      if (match) {
        const sessionId = match[1];
        const data = JSON.parse(message);
        io.to(`session:${sessionId}`).emit('session:state-update', data);
      }
    });

    logger.info('Redis subscriptions set up');
  } catch (error) {
    logger.error('Failed to set up Redis subscriptions:', error);
  }
}

export function getIO(): Server {
  return io;
}
