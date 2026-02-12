import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { sessionsApi } from '@/lib/api';
import { useAuthStore } from '@/stores/authStore';

export function SessionJoinPage() {
  const { token } = useParams<{ token: string }>();
  const navigate = useNavigate();
  const { isAuthenticated, isLoading: authLoading } = useAuthStore();
  const [isJoining, setIsJoining] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (authLoading) return;

    if (!isAuthenticated) {
      // Redirect to login with return URL
      navigate(`/login?redirect=/join/${token}`);
      return;
    }

    // Join session
    const joinSession = async () => {
      setIsJoining(true);
      try {
        const response = await sessionsApi.join(token!);
        const sessionId = response.data.sessionId || response.data.session?.id;

        if (sessionId) {
          toast.success('Joined session successfully');
          navigate(`/session/${sessionId}/waiting-room`);
        } else {
          throw new Error('Invalid session response');
        }
      } catch (err: unknown) {
        const message =
          err instanceof Error ? err.message : 'Failed to join session';
        setError(message);
        toast.error(message);
      } finally {
        setIsJoining(false);
      }
    };

    joinSession();
  }, [token, isAuthenticated, authLoading, navigate]);

  if (authLoading || isJoining) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="text-center">
          <Loader2 className="mx-auto h-8 w-8 animate-spin text-primary" />
          <p className="mt-4 text-muted-foreground">
            {authLoading ? 'Checking authentication...' : 'Joining session...'}
          </p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="card max-w-md p-6 text-center">
          <h2 className="text-xl font-semibold text-destructive">
            Unable to Join Session
          </h2>
          <p className="mt-2 text-muted-foreground">{error}</p>
          <div className="mt-6 flex justify-center gap-3">
            <button className="btn-outline" onClick={() => navigate('/')}>
              Go Home
            </button>
            <button
              className="btn-primary"
              onClick={() => window.location.reload()}
            >
              Try Again
            </button>
          </div>
        </div>
      </div>
    );
  }

  return null;
}
