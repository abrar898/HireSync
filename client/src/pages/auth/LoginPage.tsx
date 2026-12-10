import { FormEvent, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowRight, Eye, EyeOff } from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuthStore } from '@/stores/authStore';
import { apiError } from '@/lib/api';
import { DEMO_ACCOUNTS, DEMO_PASSWORD } from '@/components/Brand';
import { Avatar, Spinner } from '@/components/ui';

/** Only allow in-app redirects after login. */
export function safeNext(next: string | null): string {
  return next && next.startsWith('/') && !next.startsWith('//') ? next : '/dashboard';
}

export function LoginPage() {
  const login = useAuthStore((s) => s.login);
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const next = safeNext(params.get('next'));
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState('');

  async function signIn(mail: string, pass: string, key: string) {
    setBusy(key);
    setError('');
    try {
      const user = await login(mail, pass);
      toast.success(`Welcome back, ${user.name.split(' ')[0]}`);
      navigate(next, { replace: true });
    } catch (err) {
      setError(apiError(err, 'Sign in failed'));
      setBusy(null);
    }
  }

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    void signIn(email.trim(), password, 'form');
  };

  return (
    <>
      <h1 className="text-3xl font-bold">Sign in</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        {params.get('next')?.startsWith('/join/') ? 'Sign in to join the interview you were invited to.' : 'Welcome back to HireSync.'}
      </p>

      <form onSubmit={onSubmit} className="mt-8 space-y-4" noValidate>
        {error && (
          <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2.5 text-sm text-destructive">
            {error}
          </p>
        )}
        <div>
          <label htmlFor="email" className="label">Email</label>
          <input id="email" type="email" autoComplete="email" className="input" placeholder="you@company.com" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </div>
        <div>
          <label htmlFor="password" className="label">Password</label>
          <div className="relative">
            <input id="password" type={show ? 'text' : 'password'} autoComplete="current-password" className="input pr-10" value={password} onChange={(e) => setPassword(e.target.value)} required />
            <button type="button" onClick={() => setShow(!show)} className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-muted-foreground hover:text-foreground" aria-label={show ? 'Hide password' : 'Show password'}>
              {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </div>
        <button type="submit" className="btn-primary w-full py-2.5" disabled={!!busy || !email || !password}>
          {busy === 'form' ? <Spinner /> : <>Sign in <ArrowRight className="h-4 w-4" /></>}
        </button>
      </form>

      <div className="my-7 flex items-center gap-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
        <span className="h-px flex-1 bg-border" /> Try the demo <span className="h-px flex-1 bg-border" />
      </div>

      <div className="space-y-2">
        {DEMO_ACCOUNTS.map((a) => (
          <button
            key={a.email}
            type="button"
            disabled={!!busy}
            onClick={() => signIn(a.email, DEMO_PASSWORD, a.email)}
            className="group flex w-full items-center gap-3 rounded-xl border bg-surface px-3.5 py-3 text-left transition hover:border-primary/40 hover:bg-accent disabled:opacity-60"
          >
            <Avatar name={a.name} />
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-2 text-sm font-semibold">
                {a.label} <span className="font-normal text-muted-foreground">· {a.name}</span>
                {busy === a.email && <Spinner />}
              </span>
              <span className="mt-0.5 block text-xs text-muted-foreground">{a.blurb}</span>
            </span>
            <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground transition group-hover:translate-x-0.5 group-hover:text-primary" />
          </button>
        ))}
        <p className="pt-1 text-center text-xs text-muted-foreground">Tip: open the other account in a private window to try both sides of the interview.</p>
      </div>

      <p className="mt-8 text-center text-sm text-muted-foreground">
        New here?{' '}
        <Link to={`/register${params.get('next') ? `?next=${encodeURIComponent(next)}` : ''}`} className="font-semibold text-primary hover:underline">
          Create an account
        </Link>
      </p>
    </>
  );
}
