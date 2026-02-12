import { io, Socket } from 'socket.io-client';
import { useAuthStore } from '@/stores/authStore';

const WS_URL = import.meta.env.VITE_WS_URL || 'ws://localhost:3001';

let socket: Socket | null = null;

export function getSocket(): Socket {
  if (!socket) {
    const token = useAuthStore.getState().accessToken;

    socket = io(WS_URL, {
      auth: { token },
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: 5,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
    });

    socket.on('connect', () => {
      console.log('Socket connected:', socket?.id);
    });

    socket.on('disconnect', (reason) => {
      console.log('Socket disconnected:', reason);
    });

    socket.on('connect_error', (error) => {
      console.error('Socket connection error:', error);
    });
  }

  return socket;
}

export function disconnectSocket(): void {
  if (socket) {
    socket.disconnect();
    socket = null;
  }
}

// Session-specific socket events
export interface SessionEvents {
  // Outgoing
  'session:join': (data: { sessionId: string; userId: string }) => void;
  'session:leave': (data: { sessionId: string }) => void;
  'session:ready': (data: { sessionId: string }) => void;

  // Editor sync
  'editor:update': (data: {
    sessionId: string;
    fileIndex: number;
    changes: unknown;
  }) => void;
  'editor:cursor': (data: {
    sessionId: string;
    fileIndex: number;
    position: { line: number; column: number };
    selection?: { start: { line: number; column: number }; end: { line: number; column: number } };
  }) => void;
  'editor:file-change': (data: {
    sessionId: string;
    activeFileIndex: number;
  }) => void;

  // WebRTC signaling
  'webrtc:offer': (data: {
    sessionId: string;
    targetUserId: string;
    offer: RTCSessionDescriptionInit;
  }) => void;
  'webrtc:answer': (data: {
    sessionId: string;
    targetUserId: string;
    answer: RTCSessionDescriptionInit;
  }) => void;
  'webrtc:ice-candidate': (data: {
    sessionId: string;
    targetUserId: string;
    candidate: RTCIceCandidate;
  }) => void;

  // Run code
  'run:start': (data: {
    sessionId: string;
    files: Array<{ path: string; content: string }>;
    stdin?: string;
  }) => void;

  // Incoming events
  'session:participant-joined': (data: {
    participant: { id: string; name: string; role: string };
  }) => void;
  'session:participant-left': (data: { participantId: string }) => void;
  'session:state-change': (data: { status: string }) => void;

  'editor:remote-update': (data: {
    userId: string;
    fileIndex: number;
    changes: unknown;
  }) => void;
  'editor:remote-cursor': (data: {
    userId: string;
    fileIndex: number;
    position: { line: number; column: number };
    selection?: { start: { line: number; column: number }; end: { line: number; column: number } };
  }) => void;

  'webrtc:remote-offer': (data: {
    userId: string;
    offer: RTCSessionDescriptionInit;
  }) => void;
  'webrtc:remote-answer': (data: {
    userId: string;
    answer: RTCSessionDescriptionInit;
  }) => void;
  'webrtc:remote-ice-candidate': (data: {
    userId: string;
    candidate: RTCIceCandidate;
  }) => void;

  'run:result': (data: {
    jobId: string;
    status: 'completed' | 'error' | 'timeout';
    stdout: string;
    stderr: string;
    exitCode: number;
    executionTimeMs: number;
  }) => void;
}

export function emitSessionEvent<K extends keyof SessionEvents>(
  event: K,
  ...args: Parameters<SessionEvents[K]>
): void {
  const sock = getSocket();
  sock.emit(event, ...args);
}

export function onSessionEvent<K extends keyof SessionEvents>(
  event: K,
  handler: (...args: Parameters<SessionEvents[K]>) => void
): () => void {
  const sock = getSocket();
  sock.on(event, handler as (...args: unknown[]) => void);
  return () => sock.off(event, handler as (...args: unknown[]) => void);
}
