import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { AlertCircle } from 'lucide-react';
import { apiError, sessionsApi } from '@/lib/api';
import { useAuthStore } from '@/stores/authStore';
import { Logo } from '@/components/Brand';
import { PageSpinner } from '@/components/ui';

export function SessionJoinPage() {
  const { token } = useParams<{ token: string }>();
  const navigate = useNavigate();
  const { isAuthenticated, isLoading } = useAuthStore();
  const [error, setError] = useState('');
  const started = useRef(false);

  useEffect(() => {
    if (!isAuthenticated || !token || started.current) return;
    started.current = true;
    sessionsApi
      .join(token)
      .then(({ data }) => navigate(`/session/${data.sessionId}`, { replace: true }))
      .catch((err) => setError(apiError(err, 'This invite link is not valid')));
  }, [isAuthenticated, token, navigate]);

  if (isLoading) return <PageSpinner />;
  if (!isAuthenticated) return <Navigate to={`/login?next=${encodeURIComponent(`/join/${token}`)}`} replace />;

  return (
    <div className="flex min-h-[100dvh] flex-col items-center justify-center px-4">
      <Logo className="mb-8" />
      {error ? (
        <div className="card max-w-sm p-6 text-center animate-fade-up">
          <AlertCircle className="mx-auto h-8 w-8 text-destructive" />
          <h1 className="mt-3 text-lg font-semibold">Can't join this interview</h1>
          <p className="mt-1.5 text-sm text-muted-foreground">{error}</p>
          <Link to="/dashboard" className="btn-primary mt-5">Go to dashboard</Link>
        </div>
      ) : (
        <div className="text-center">
          <PageSpinner />
          <p className="-mt-16 text-sm text-muted-foreground">Joining the interview…</p>
        </div>
      )}
    </div>
  );
}
