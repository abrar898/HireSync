import { useCallback, useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { getSocket } from '@/lib/socket';
import { api } from '@/lib/api';
import { getTrack, Mesh } from '@/lib/rtc';
import type { ChatMessage, Presence, RunResult, SessionFile, SessionState } from '@/types';

export type Connection = 'connecting' | 'connected' | 'reconnecting' | 'error';

interface RoomOptions {
  sessionId: string;
  token: string;
  selfId: string;
  /** Called when someone else changes a file, so the editor can apply it. */
  onRemoteEdit: (path: string, content: string) => void;
}

/**
 * Everything realtime about an interview room: the socket, presence, shared
 * files, chat, run results, session state and the WebRTC call.
 */
export function useRoom({ sessionId, token, selfId, onRemoteEdit }: RoomOptions) {
  const socket = getSocket(token);
  const [connection, setConnection] = useState<Connection>(socket.connected ? 'connected' : 'connecting');
  const [joined, setJoined] = useState(false);
  const [error, setError] = useState('');
  const [files, setFiles] = useState<SessionFile[]>([]);
  const [presence, setPresence] = useState<Presence[]>([]);
  const [chat, setChat] = useState<ChatMessage[]>([]);
  const [typing, setTyping] = useState<string | null>(null);
  const [state, setState] = useState<SessionState | null>(null);
  const [remoteRun, setRemoteRun] = useState<{ name: string; result: RunResult | null } | null>(null);
  const [cursors, setCursors] = useState<Record<string, { name: string; line: number; column: number }>>({});
  const [streams, setStreams] = useState<Record<string, MediaStream>>({});
  const [peerStates, setPeerStates] = useState<Record<string, RTCPeerConnectionState>>({});
  const [mic, setMic] = useState<MediaStreamTrack | null>(null);
  const [cam, setCam] = useState<MediaStreamTrack | null>(null);

  const meshRef = useRef<Mesh | null>(null);
  const editRef = useRef(onRemoteEdit);
  editRef.current = onRemoteEdit;
  const typingTimer = useRef<ReturnType<typeof setTimeout>>();

  useEffect(() => {
    const mesh = new Mesh(socket, selfId, {
      onStream: (userId, stream) => setStreams((s) => ({ ...s, [userId]: stream })),
      onPeerState: (userId, st) => setPeerStates((s) => ({ ...s, [userId]: st })),
    });
    meshRef.current = mesh;

    const join = () => socket.emit('session:join', { sessionId });
    const handlers: Record<string, (...args: any[]) => void> = {
      connect: () => {
        setConnection('connected');
        join();
      },
      disconnect: () => setConnection('reconnecting'),
      connect_error: (err: Error) => {
        setConnection('error');
        // An expired access token: any authenticated API call refreshes it, which
        // gives us a new token and therefore a new socket.
        if (err?.message === 'Invalid token') void api.get('/api/v1/users/me').catch(() => undefined);
      },
      'session:error': (d: { message: string }) => setError(d.message),
      'session:state': (d: { files: SessionFile[]; presence: Presence[]; chat: ChatMessage[]; state: SessionState }) => {
        setJoined(true);
        setError('');
        setFiles(d.files);
        d.files.forEach((f) => editRef.current(f.path, f.content));
        setPresence(d.presence);
        setChat(d.chat ?? []);
        setState(d.state);
        // We arrived last, so we call everyone who's already here.
        d.presence.filter((p) => p.userId !== selfId).forEach((p) => mesh.connect(p.userId));
      },
      'user:joined': (p: Presence) => {
        setPresence((list) => [...list.filter((x) => x.userId !== p.userId), p]);
        toast(`${p.name} joined`, { icon: '👋' });
      },
      'user:left': ({ userId }: { userId: string }) => {
        setPresence((list) => {
          const gone = list.find((p) => p.userId === userId);
          if (gone) toast(`${gone.name} left`);
          return list.filter((p) => p.userId !== userId);
        });
        mesh.disconnect(userId);
        setStreams(({ [userId]: _, ...rest }) => rest);
        setCursors(({ [userId]: _, ...rest }) => rest);
      },
      'editor:change': ({ path, content }: { path: string; content: string }) => {
        setFiles((fs) => fs.map((f) => (f.path === path ? { ...f, content } : f)));
        editRef.current(path, content);
      },
      'editor:cursor': (d: { userId: string; name: string; position: { line: number; column: number } }) =>
        setCursors((c) => ({ ...c, [d.userId]: { name: d.name, ...d.position } })),
      'run:start': ({ name }: { name: string }) => setRemoteRun({ name, result: null }),
      'run:result': (r: RunResult & { name: string }) => setRemoteRun({ name: r.name, result: r }),
      'chat:message': (m: ChatMessage) => {
        setChat((c) => (c.some((x) => x.id === m.id) ? c : [...c, m]));
        setTyping(null);
      },
      'chat:typing': ({ name, isTyping }: { name: string; isTyping: boolean }) => setTyping(isTyping ? name : null),
      'session:state-update': ({ state: next }: { state: SessionState }) => setState(next),
    };

    Object.entries(handlers).forEach(([event, fn]) => socket.on(event, fn));
    if (socket.connected) join();

    return () => {
      Object.entries(handlers).forEach(([event, fn]) => socket.off(event, fn));
      socket.emit('session:leave');
      mesh.destroy();
      meshRef.current = null;
    };
  }, [socket, sessionId, selfId]);

  // Stop the camera and mic when leaving the room.
  useEffect(() => () => mic?.stop(), [mic]);
  useEffect(() => () => cam?.stop(), [cam]);

  const sendEdit = useCallback(
    (path: string, content: string) => {
      setFiles((fs) => fs.map((f) => (f.path === path ? { ...f, content } : f)));
      socket.emit('editor:change', { path, content });
    },
    [socket]
  );

  const sendCursor = useCallback(
    (path: string, line: number, column: number) => socket.emit('editor:cursor', { path, position: { line, column } }),
    [socket]
  );

  const sendChat = useCallback(
    (message: string) => {
      socket.emit('chat:message', { message });
      socket.emit('chat:typing', { isTyping: false });
    },
    [socket]
  );

  const sendTyping = useCallback(() => {
    socket.emit('chat:typing', { isTyping: true });
    clearTimeout(typingTimer.current);
    typingTimer.current = setTimeout(() => socket.emit('chat:typing', { isTyping: false }), 2500);
  }, [socket]);

  const announceRun = useCallback(() => socket.emit('run:start'), [socket]);
  const shareRun = useCallback((r: RunResult) => socket.emit('run:result', r), [socket]);

  const toggle = useCallback(async (kind: 'audio' | 'video') => {
    const [current, set] = kind === 'audio' ? [mic, setMic] : [cam, setCam];
    if (current) {
      current.stop();
      meshRef.current?.setTrack(kind, null);
      set(null);
      return;
    }
    const { track, error: err } = await getTrack(kind);
    if (!track) {
      toast.error(err ?? 'Could not start the device');
      return;
    }
    meshRef.current?.setTrack(kind, track);
    set(track);
  }, [mic, cam]);

  return {
    connection, joined, error, files, presence, chat, typing, state, setState, remoteRun, cursors,
    streams, peerStates, mic, cam, sendEdit, sendCursor, sendChat, sendTyping, announceRun, shareRun, toggle,
  };
}
