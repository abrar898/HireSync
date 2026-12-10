import { Server as HttpServer } from 'http';
import { Server, Socket } from 'socket.io';
import jwt from 'jsonwebtoken';
import { config, corsOrigin } from '../config/index.js';
import { logger } from '../utils/logger.js';
import { Session } from '../models/Session.js';
import { User } from '../models/User.js';
import { getRedisClient, getRedisSubscriber } from '../config/redis.js';

/**
 * Realtime protocol for an interview room. Every event is scoped to the room
 * the socket joined with `session:join`; nothing is accepted before that.
 *
 * client -> server                     server -> client
 *   session:join   { sessionId }         session:state   { files, presence, chat, state }
 *   session:leave                        user:joined     { userId, name, role }
 *   editor:change  { path, content }     user:left       { userId }
 *   editor:cursor  { path, position }    editor:change / editor:cursor (from others)
 *   run:start                            run:start       { userId, name }
 *   run:result     { stdout, ... }       run:result      { userId, name, ... }
 *   chat:message   { message }           chat:message    { id, userId, name, message, timestamp }
 *   chat:typing    { isTyping }          chat:typing     { userId, name, isTyping }
 *   rtc:offer|answer|ice-candidate { targetUserId, ... } -> forwarded with fromUserId
 *                                        session:state-update { state }
 */

interface AuthedSocket extends Socket {
  userId?: string;
  email?: string;
  name?: string;
  role?: 'host' | 'guest';
  sessionId?: string;
}

interface JwtPayload {
  sub: string;
  email: string;
  role: string;
}

interface Presence {
  userId: string;
  name: string;
  email: string;
  role: 'host' | 'guest';
  joinedAt: string;
}

const MAX_FILE_BYTES = 200_000;
const MAX_CHAT_LENGTH = 2000;
const CHAT_HISTORY = 100;
const SAVE_DEBOUNCE_MS = 1500;

let io: Server;

// Latest editor content per session, flushed to MongoDB shortly after typing stops.
const pendingSaves = new Map<string, { files: Map<string, string>; timer: NodeJS.Timeout }>();

function scheduleSave(sessionId: string, path: string, content: string): void {
  const entry = pendingSaves.get(sessionId) ?? { files: new Map<string, string>(), timer: undefined as unknown as NodeJS.Timeout };
  entry.files.set(path, content);
  clearTimeout(entry.timer);
  entry.timer = setTimeout(() => void flushSave(sessionId), SAVE_DEBOUNCE_MS);
  pendingSaves.set(sessionId, entry);
}

async function flushSave(sessionId: string): Promise<void> {
  const entry = pendingSaves.get(sessionId);
  if (!entry) return;
  pendingSaves.delete(sessionId);
  clearTimeout(entry.timer);
  try {
    await Promise.all(
      [...entry.files].map(([path, content]) =>
        Session.updateOne({ _id: sessionId, 'files.path': path }, { $set: { 'files.$.content': content } })
      )
    );
  } catch (error) {
    logger.error('Failed to save editor content:', error);
  }
}

const room = (sessionId: string) => `session:${sessionId}`;

export function initializeSocket(server: HttpServer): Server {
  io = new Server(server, {
    cors: { origin: corsOrigin, methods: ['GET', 'POST'], credentials: true },
    pingTimeout: 60000,
    pingInterval: 25000,
    maxHttpBufferSize: 1e6,
  });

  io.use((socket: AuthedSocket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      if (!token) return next(new Error('Authentication required'));
      const decoded = jwt.verify(token, config.jwtSecret) as JwtPayload;
      socket.userId = decoded.sub;
      socket.email = decoded.email;
      next();
    } catch {
      next(new Error('Invalid token'));
    }
  });

  io.on('connection', (socket: AuthedSocket) => {
    logger.debug(`Socket connected: ${socket.id} (${socket.email})`);

    socket.on('session:join', async (data: { sessionId?: string }) => {
      try {
        const sessionId = String(data?.sessionId ?? '');
        if (socket.sessionId && socket.sessionId !== sessionId) await leave(socket);

        const session = await Session.findById(sessionId).catch(() => null);
        if (!session) {
          socket.emit('session:error', { message: 'Session not found' });
          return;
        }

        const isHost = session.hostUserId.toString() === socket.userId;
        const isGuest = session.guestUserId?.toString() === socket.userId;
        if (!isHost && !isGuest) {
          socket.emit('session:error', { message: 'You are not part of this interview' });
          return;
        }

        const user = await User.findById(socket.userId).select('name').lean();
        socket.name = user?.name || socket.email || 'Participant';
        socket.role = isHost ? 'host' : 'guest';
        socket.sessionId = sessionId;
        await socket.join(room(sessionId));

        const store = getRedisClient();
        const presence: Presence = {
          userId: socket.userId!,
          name: socket.name,
          email: socket.email!,
          role: socket.role,
          joinedAt: new Date().toISOString(),
        };
        await store.hset(`session:${sessionId}:presence`, socket.userId!, JSON.stringify(presence));
        await store.expire(`session:${sessionId}:presence`, 6 * 3600);

        socket.to(room(sessionId)).emit('user:joined', {
          userId: presence.userId,
          name: presence.name,
          role: presence.role,
        });

        // Unsaved edits are newer than what MongoDB has.
        const pending = pendingSaves.get(sessionId)?.files;
        const files = session.files.map((f) => ({
          path: f.path,
          language: f.language,
          content: pending?.get(f.path) ?? f.content,
        }));

        const [presenceData, chatRaw] = await Promise.all([
          store.hgetall(`session:${sessionId}:presence`),
          store.lrange(`session:${sessionId}:chat`, 0, -1),
        ]);

        socket.emit('session:state', {
          sessionId,
          state: session.state,
          files,
          presence: Object.values(presenceData).map((p) => JSON.parse(p) as Presence),
          chat: chatRaw.map((c) => JSON.parse(c)),
        });
      } catch (error) {
        logger.error('Error joining session:', error);
        socket.emit('session:error', { message: 'Failed to join session' });
      }
    });

    socket.on('session:leave', () => void leave(socket));

    socket.on('editor:change', (data: { path?: string; content?: string }) => {
      if (!socket.sessionId || typeof data?.path !== 'string' || typeof data?.content !== 'string') return;
      if (data.content.length > MAX_FILE_BYTES) return;
      socket.to(room(socket.sessionId)).emit('editor:change', {
        userId: socket.userId,
        path: data.path,
        content: data.content,
      });
      scheduleSave(socket.sessionId, data.path, data.content);
    });

    socket.on('editor:cursor', (data: { path?: string; position?: { line: number; column: number } }) => {
      if (!socket.sessionId || !data?.position) return;
      socket.to(room(socket.sessionId)).emit('editor:cursor', {
        userId: socket.userId,
        name: socket.name,
        path: data.path,
        position: { line: Number(data.position.line) || 1, column: Number(data.position.column) || 1 },
      });
    });

    socket.on('run:start', () => {
      if (!socket.sessionId) return;
      socket.to(room(socket.sessionId)).emit('run:start', { userId: socket.userId, name: socket.name });
    });

    socket.on('run:result', (data: { stdout?: string; stderr?: string; exitCode?: number; executionTimeMs?: number; status?: string }) => {
      if (!socket.sessionId) return;
      const clip = (s: unknown) => String(s ?? '').slice(0, 20_000);
      socket.to(room(socket.sessionId)).emit('run:result', {
        userId: socket.userId,
        name: socket.name,
        stdout: clip(data?.stdout),
        stderr: clip(data?.stderr),
        exitCode: Number(data?.exitCode) || 0,
        executionTimeMs: Number(data?.executionTimeMs) || 0,
        status: data?.status === 'timeout' || data?.status === 'error' ? data.status : 'completed',
      });
    });

    socket.on('chat:message', async (data: { message?: string }) => {
      if (!socket.sessionId) return;
      const message = String(data?.message ?? '').trim().slice(0, MAX_CHAT_LENGTH);
      if (!message) return;
      const entry = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        userId: socket.userId,
        name: socket.name,
        message,
        timestamp: new Date().toISOString(),
      };
      io.to(room(socket.sessionId)).emit('chat:message', entry);
      const store = getRedisClient();
      const key = `session:${socket.sessionId}:chat`;
      await store.rpush(key, JSON.stringify(entry));
      await store.ltrim(key, -CHAT_HISTORY, -1);
      await store.expire(key, 24 * 3600);
    });

    socket.on('chat:typing', (data: { isTyping?: boolean }) => {
      if (!socket.sessionId) return;
      socket.to(room(socket.sessionId)).emit('chat:typing', {
        userId: socket.userId,
        name: socket.name,
        isTyping: !!data?.isTyping,
      });
    });

    // WebRTC signaling: forward to one participant in the same room.
    for (const event of ['rtc:offer', 'rtc:answer', 'rtc:ice-candidate'] as const) {
      socket.on(event, (data: { targetUserId?: string; [key: string]: unknown }) => {
        if (!socket.sessionId || !data?.targetUserId) return;
        const { targetUserId, ...payload } = data;
        for (const target of socketsForUser(String(targetUserId), socket.sessionId)) {
          target.emit(event, { ...payload, fromUserId: socket.userId });
        }
      });
    }

    socket.on('disconnect', () => void leave(socket));
  });

  void setupSubscriptions();
  return io;
}

async function leave(socket: AuthedSocket): Promise<void> {
  const sessionId = socket.sessionId;
  if (!sessionId) return;
  socket.sessionId = undefined;
  await socket.leave(room(sessionId));

  // Keep the user present if they still have another tab in the room.
  const stillHere = socketsForUser(socket.userId!, sessionId).length > 0;
  if (!stillHere) {
    await getRedisClient().hdel(`session:${sessionId}:presence`, socket.userId!);
    io.to(room(sessionId)).emit('user:left', { userId: socket.userId });
  }

  if (!io.sockets.adapter.rooms.get(room(sessionId))?.size) await flushSave(sessionId);
}

function socketsForUser(userId: string, sessionId: string): AuthedSocket[] {
  const members = io.sockets.adapter.rooms.get(room(sessionId));
  if (!members) return [];
  const result: AuthedSocket[] = [];
  for (const id of members) {
    const s = io.sockets.sockets.get(id) as AuthedSocket | undefined;
    if (s?.userId === userId) result.push(s);
  }
  return result;
}

async function setupSubscriptions(): Promise<void> {
  try {
    const subscriber = await getRedisSubscriber();
    subscriber.psubscribe('session:*:state');
    subscriber.on('pmessage', (_pattern, channel, message) => {
      const match = channel.match(/^session:(.+):state$/);
      if (match) io.to(room(match[1])).emit('session:state-update', JSON.parse(message));
    });
  } catch (error) {
    logger.error('Failed to set up pub/sub subscriptions:', error);
  }
}

export function getIO(): Server {
  return io;
}
