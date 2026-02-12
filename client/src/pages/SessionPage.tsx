import { useEffect, useRef, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import Editor from '@monaco-editor/react';
import {
  Play,
  Square,
  Mic,
  MicOff,
  Video,
  VideoOff,
  Monitor,
  Users,
  MessageSquare,
  Settings,
  PhoneOff,
  Loader2,
  Circle,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { sessionsApi } from '@/lib/api';
import { useSessionStore } from '@/stores/sessionStore';
import { useAuthStore } from '@/stores/authStore';
import { getSocket, emitSessionEvent, onSessionEvent } from '@/lib/socket';
import { createWebRTCManager, WebRTCManager } from '@/lib/webrtc';
import { cn, formatDuration } from '@/lib/utils';
import type { Session, RunResult } from '@/types';

export function SessionPage() {
  const { sessionId } = useParams<{ sessionId: string }>();
  const navigate = useNavigate();
  const { user } = useAuthStore();
  const {
    files,
    activeFileIndex,
    updateFileContent,
    isRunning,
    setRunning,
    runResult,
    setRunResult,
    isMicEnabled,
    isCameraEnabled,
    toggleMic,
    toggleCamera,
    isRecording,
    setRecording,
    setLocalStream,
    addRemoteStream,
    removeRemoteStream,
    localStream,
    remoteStreams,
    setSession,
    participants,
    addParticipant,
    removeParticipant,
    resetSession,
  } = useSessionStore();

  const webrtcRef = useRef<WebRTCManager | null>(null);
  const localVideoRef = useRef<HTMLVideoElement>(null);
  const [elapsedTime, setElapsedTime] = useState(0);
  const [showParticipants, setShowParticipants] = useState(false);

  // Fetch session data
  const { data: session, isLoading } = useQuery({
    queryKey: ['session', sessionId],
    queryFn: () => sessionsApi.get(sessionId!),
    select: (res) => (res.data.session || res.data) as Session,
    enabled: !!sessionId,
  });

  // Initialize session
  useEffect(() => {
    if (session && user) {
      setSession(
        session.id,
        session.hostUserId === user.id,
        session.language
      );

      // Connect to socket
      const socket = getSocket();
      socket.emit('session:join', { sessionId: session.id, userId: user.id });

      // Set up event listeners
      const cleanups = [
        onSessionEvent('session:participant-joined', ({ participant }) => {
          addParticipant({
            ...participant,
            isHost: participant.id === session.hostUserId,
          });
          toast.success(`${participant.name} joined`);
          // Create WebRTC offer for new participant
          webrtcRef.current?.createOffer(participant.id);
        }),
        onSessionEvent('session:participant-left', ({ participantId }) => {
          removeParticipant(participantId);
        }),
        onSessionEvent('run:result', (result) => {
          setRunResult(result as RunResult);
          setRunning(false);
        }),
      ];

      return () => {
        cleanups.forEach((cleanup) => cleanup());
        socket.emit('session:leave', { sessionId: session.id });
        resetSession();
      };
    }
  }, [session, user]);

  // Initialize WebRTC
  useEffect(() => {
    if (session && !webrtcRef.current) {
      webrtcRef.current = createWebRTCManager(
        (userId, stream) => addRemoteStream(userId, stream),
        (userId) => removeRemoteStream(userId)
      );

      webrtcRef.current.initialize(session.id).then((stream) => {
        setLocalStream(stream);
        if (localVideoRef.current) {
          localVideoRef.current.srcObject = stream;
        }
      }).catch((err) => {
        console.error('Failed to initialize WebRTC:', err);
        toast.error('Failed to access camera/microphone');
      });

      return () => {
        webrtcRef.current?.cleanup();
        webrtcRef.current = null;
      };
    }
  }, [session]);

  // Timer
  useEffect(() => {
    if (session?.state === 'live') {
      const interval = setInterval(() => {
        setElapsedTime((prev) => prev + 1);
      }, 1000);
      return () => clearInterval(interval);
    }
  }, [session?.state]);

  // Set local video source when stream changes
  useEffect(() => {
    if (localVideoRef.current && localStream) {
      localVideoRef.current.srcObject = localStream;
    }
  }, [localStream]);

  const handleRunCode = async () => {
    if (!sessionId) return;

    setRunning(true);
    setRunResult(null);

    emitSessionEvent('run:start', {
      sessionId,
      files: files.map((f) => ({ path: f.path, content: f.content })),
    });
  };

  const handleToggleMic = () => {
    toggleMic();
    webrtcRef.current?.toggleAudio(!isMicEnabled);
  };

  const handleToggleCamera = () => {
    toggleCamera();
    webrtcRef.current?.toggleVideo(!isCameraEnabled);
  };

  const handleEndSession = () => {
    if (confirm('Are you sure you want to end this session?')) {
      navigate('/sessions');
    }
  };

  const handleToggleRecording = () => {
    if (isRecording) {
      sessionsApi.stopRecording(sessionId!);
      setRecording(false);
      toast.success('Recording stopped');
    } else {
      sessionsApi.startRecording(sessionId!);
      setRecording(true, Date.now());
      toast.success('Recording started');
    }
  };

  if (isLoading) {
    return (
      <div className="flex h-screen items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!session) {
    return (
      <div className="flex h-screen items-center justify-center">
        <div className="text-center">
          <h2 className="text-xl font-semibold">Session not found</h2>
          <button className="btn-primary mt-4" onClick={() => navigate('/sessions')}>
            Back to Sessions
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-screen flex-col">
      {/* Top bar */}
      <header className="flex h-14 items-center justify-between border-b bg-background px-4">
        <div className="flex items-center gap-4">
          <span className="font-semibold capitalize">{session.language} Interview</span>
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Circle
              className={cn(
                'h-2 w-2',
                session.state === 'live' ? 'fill-green-500 text-green-500' : 'fill-gray-400'
              )}
            />
            {formatDuration(elapsedTime)}
          </div>
          {isRecording && (
            <span className="flex items-center gap-1 text-sm text-red-500">
              <Circle className="h-2 w-2 animate-pulse fill-red-500" />
              Recording
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            className="btn-ghost btn-icon"
            onClick={() => setShowParticipants(!showParticipants)}
          >
            <Users className="h-4 w-4" />
          </button>
          <button className="btn-ghost btn-icon">
            <MessageSquare className="h-4 w-4" />
          </button>
          <button className="btn-ghost btn-icon">
            <Settings className="h-4 w-4" />
          </button>
          <button className="btn-destructive btn-sm" onClick={handleEndSession}>
            <PhoneOff className="mr-2 h-4 w-4" />
            End
          </button>
        </div>
      </header>

      {/* Main content */}
      <div className="flex flex-1 overflow-hidden">
        {/* Editor panel */}
        <div className="flex flex-1 flex-col">
          {/* Editor toolbar */}
          <div className="flex h-10 items-center justify-between border-b bg-muted/30 px-4">
            <div className="flex items-center gap-2">
              <span className="text-sm font-medium">{files[activeFileIndex]?.path}</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                className={cn('btn-sm', isRunning ? 'btn-destructive' : 'btn-primary')}
                onClick={handleRunCode}
                disabled={isRunning}
              >
                {isRunning ? (
                  <>
                    <Square className="mr-2 h-3 w-3" />
                    Running...
                  </>
                ) : (
                  <>
                    <Play className="mr-2 h-3 w-3" />
                    Run
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Monaco Editor */}
          <div className="flex-1">
            <Editor
              height="100%"
              language={session.language}
              value={files[activeFileIndex]?.content || ''}
              onChange={(value) => updateFileContent(activeFileIndex, value || '')}
              theme="vs-dark"
              options={{
                fontSize: 14,
                fontFamily: "'JetBrains Mono', 'Fira Code', monospace",
                minimap: { enabled: false },
                scrollBeyondLastLine: false,
                automaticLayout: true,
                tabSize: 2,
                wordWrap: 'on',
              }}
            />
          </div>

          {/* Output panel */}
          {runResult && (
            <div className="h-48 border-t bg-muted/30">
              <div className="flex h-8 items-center border-b px-4">
                <span className="text-sm font-medium">Output</span>
                <span className="ml-2 text-xs text-muted-foreground">
                  ({runResult.executionTimeMs}ms)
                </span>
              </div>
              <pre className="h-40 overflow-auto p-4 font-mono text-sm">
                {runResult.stdout && (
                  <div className="text-foreground">{runResult.stdout}</div>
                )}
                {runResult.stderr && (
                  <div className="text-red-500">{runResult.stderr}</div>
                )}
                {runResult.exitCode !== 0 && (
                  <div className="mt-2 text-yellow-500">
                    Exit code: {runResult.exitCode}
                  </div>
                )}
              </pre>
            </div>
          )}
        </div>

        {/* Video sidebar */}
        <div className="flex w-72 flex-col border-l bg-muted/20">
          {/* Local video */}
          <div className="relative aspect-video w-full border-b bg-black">
            <video
              ref={localVideoRef}
              autoPlay
              playsInline
              muted
              className="h-full w-full object-cover"
            />
            <div className="absolute bottom-2 left-2 rounded bg-black/50 px-2 py-1 text-xs text-white">
              You
            </div>
          </div>

          {/* Remote videos */}
          <div className="flex-1 space-y-2 overflow-auto p-2">
            {Array.from(remoteStreams.entries()).map(([participantId, stream]) => (
              <div key={participantId} className="relative aspect-video w-full bg-black">
                <video
                  autoPlay
                  playsInline
                  className="h-full w-full object-cover"
                  ref={(el) => {
                    if (el) el.srcObject = stream;
                  }}
                />
                <div className="absolute bottom-2 left-2 rounded bg-black/50 px-2 py-1 text-xs text-white">
                  {participants.find((p) => p.id === participantId)?.name || 'Participant'}
                </div>
              </div>
            ))}
          </div>

          {/* Video controls */}
          <div className="flex items-center justify-center gap-2 border-t p-3">
            <button
              className={cn(
                'btn-icon rounded-full',
                isMicEnabled ? 'btn-ghost' : 'bg-red-500 text-white hover:bg-red-600'
              )}
              onClick={handleToggleMic}
            >
              {isMicEnabled ? <Mic className="h-4 w-4" /> : <MicOff className="h-4 w-4" />}
            </button>
            <button
              className={cn(
                'btn-icon rounded-full',
                isCameraEnabled ? 'btn-ghost' : 'bg-red-500 text-white hover:bg-red-600'
              )}
              onClick={handleToggleCamera}
            >
              {isCameraEnabled ? <Video className="h-4 w-4" /> : <VideoOff className="h-4 w-4" />}
            </button>
            <button className="btn-ghost btn-icon rounded-full">
              <Monitor className="h-4 w-4" />
            </button>
            <button
              className={cn(
                'btn-icon rounded-full',
                isRecording ? 'bg-red-500 text-white hover:bg-red-600' : 'btn-ghost'
              )}
              onClick={handleToggleRecording}
            >
              <Circle className={cn('h-4 w-4', isRecording && 'fill-white')} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
