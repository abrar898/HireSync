import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { useAuthStore } from '@/stores/authStore';
import { PageSpinner } from '@/components/ui';

/** OAuth lands here with tokens in the URL fragment (never sent to a server). */
export function AuthCallbackPage() {
  const navigate = useNavigate();
  const { setTokens, fetchUser } = useAuthStore();

  useEffect(() => {
    const params = new URLSearchParams(window.location.hash.slice(1));
    const accessToken = params.get('accessToken');
    const refreshToken = params.get('refreshToken');
    window.history.replaceState(null, '', window.location.pathname);

    if (!accessToken || !refreshToken) {
      toast.error('Sign in failed. Please try again.');
      navigate('/login', { replace: true });
      return;
    }
    setTokens(accessToken, refreshToken);
    void fetchUser().then(() => navigate('/dashboard', { replace: true }));
  }, [navigate, setTokens, fetchUser]);

  return <PageSpinner />;
}
