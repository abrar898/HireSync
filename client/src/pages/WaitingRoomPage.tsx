import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Mic,
  MicOff,
  Video,
  VideoOff,
  Monitor,
  Wifi,
  WifiOff,
  CheckCircle,
  XCircle,
  Loader2,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { sessionsApi } from '@/lib/api';
import { cn } from '@/lib/utils';
import type { Session } from '@/types';

interface DeviceCheck {
  name: string;
  status: 'checking' | 'passed' | 'failed';
  message?: string;
}

export function WaitingRoomPage() {
  const { sessionId } = useParams<{ sessionId: string }>();
  const navigate = useNavigate();

  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [isMicEnabled, setIsMicEnabled] = useState(true);
  const [isCameraEnabled, setIsCameraEnabled] = useState(true);
  const [checks, setChecks] = useState<DeviceCheck[]>([
    { name: 'Camera', status: 'checking' },
    { name: 'Microphone', status: 'checking' },
    { name: 'Network', status: 'checking' },
  ]);

  const { data: session, isLoading } = useQuery({
    queryKey: ['session', sessionId],
    queryFn: () => sessionsApi.get(sessionId!),
    select: (res) => (res.data.session || res.data) as Session,
    enabled: !!sessionId,
  });

  // Run device checks
  useEffect(() => {
    const runChecks = async () => {
      // Camera check
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: true,
          audio: true,
        });
        setLocalStream(stream);

        setChecks((prev) =>
          prev.map((c) =>
            c.name === 'Camera' ? { ...c, status: 'passed' } : c
          )
        );
        setChecks((prev) =>
          prev.map((c) =>
            c.name === 'Microphone' ? { ...c, status: 'passed' } : c
          )
        );
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Permission denied';
        setChecks((prev) =>
          prev.map((c) =>
            c.name === 'Camera'
              ? { ...c, status: 'failed', message }
              : c
          )
        );
        setChecks((prev) =>
          prev.map((c) =>
            c.name === 'Microphone'
              ? { ...c, status: 'failed', message }
              : c
          )
        );
      }

      // Network check
      try {
        const start = Date.now();
        await fetch('/api/v1/auth/me', { method: 'HEAD' });
        const latency = Date.now() - start;

        setChecks((prev) =>
          prev.map((c) =>
            c.name === 'Network'
              ? {
                  ...c,
                  status: 'passed',
                  message: `${latency}ms latency`,
                }
              : c
          )
        );
      } catch {
        setChecks((prev) =>
          prev.map((c) =>
            c.name === 'Network'
              ? { ...c, status: 'failed', message: 'Connection issue' }
              : c
          )
        );
      }
    };

    runChecks();

    return () => {
      localStream?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  const toggleMic = () => {
    if (localStream) {
      localStream.getAudioTracks().forEach((track) => {
        track.enabled = !isMicEnabled;
      });
      setIsMicEnabled(!isMicEnabled);
    }
  };

  const toggleCamera = () => {
    if (localStream) {
      localStream.getVideoTracks().forEach((track) => {
        track.enabled = !isCameraEnabled;
      });
      setIsCameraEnabled(!isCameraEnabled);
    }
  };

  const handleJoinSession = () => {
    // Stop preview stream (it will be restarted in SessionPage)
    localStream?.getTracks().forEach((track) => track.stop());
    navigate(`/session/${sessionId}`);
  };

  const allChecksPassed = checks.every((c) => c.status === 'passed');
  const hasFailedChecks = checks.some((c) => c.status === 'failed');

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4">
      <div className="w-full max-w-2xl">
        <div className="card overflow-hidden">
          {/* Video preview */}
          <div className="relative aspect-video bg-black">
            {localStream ? (
              <video
                autoPlay
                playsInline
                muted
                className={cn(
                  'h-full w-full object-cover',
                  !isCameraEnabled && 'hidden'
                )}
                ref={(el) => {
                  if (el) el.srcObject = localStream;
                }}
              />
            ) : null}
            {!isCameraEnabled && (
              <div className="absolute inset-0 flex items-center justify-center">
                <VideoOff className="h-16 w-16 text-muted-foreground" />
              </div>
            )}

            {/* Controls overlay */}
            <div className="absolute bottom-4 left-1/2 flex -translate-x-1/2 gap-2">
              <button
                className={cn(
                  'btn-icon rounded-full',
                  isMicEnabled
                    ? 'bg-white/20 text-white hover:bg-white/30'
                    : 'bg-red-500 text-white hover:bg-red-600'
                )}
                onClick={toggleMic}
              >
                {isMicEnabled ? (
                  <Mic className="h-5 w-5" />
                ) : (
                  <MicOff className="h-5 w-5" />
                )}
              </button>
              <button
                className={cn(
                  'btn-icon rounded-full',
                  isCameraEnabled
                    ? 'bg-white/20 text-white hover:bg-white/30'
                    : 'bg-red-500 text-white hover:bg-red-600'
                )}
                onClick={toggleCamera}
              >
                {isCameraEnabled ? (
                  <Video className="h-5 w-5" />
                ) : (
                  <VideoOff className="h-5 w-5" />
                )}
              </button>
            </div>
          </div>

          {/* Content */}
          <div className="p-6">
            <h1 className="text-xl font-semibold">Ready to join?</h1>
            <p className="mt-1 text-muted-foreground">
              {session?.language} Interview
            </p>

            {/* Device checks */}
            <div className="mt-6 space-y-3">
              {checks.map((check) => (
                <div key={check.name} className="flex items-center gap-3">
                  {check.status === 'checking' && (
                    <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
                  )}
                  {check.status === 'passed' && (
                    <CheckCircle className="h-5 w-5 text-green-500" />
                  )}
                  {check.status === 'failed' && (
                    <XCircle className="h-5 w-5 text-red-500" />
                  )}
                  <span className="flex-1">{check.name}</span>
                  {check.message && (
                    <span className="text-sm text-muted-foreground">
                      {check.message}
                    </span>
                  )}
                </div>
              ))}
            </div>

            {/* Warning for failed checks */}
            {hasFailedChecks && (
              <div className="mt-4 rounded-lg bg-yellow-50 p-3 text-sm text-yellow-800 dark:bg-yellow-900/20 dark:text-yellow-200">
                Some device checks failed. You can still join, but may experience issues.
              </div>
            )}

            {/* Join button */}
            <button
              className="btn-primary mt-6 w-full"
              onClick={handleJoinSession}
              disabled={checks.some((c) => c.status === 'checking')}
            >
              {checks.some((c) => c.status === 'checking')
                ? 'Checking devices...'
                : 'Join Session'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
