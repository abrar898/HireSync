import { FormEvent, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Code2, Users } from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuthStore } from '@/stores/authStore';
import { apiError } from '@/lib/api';
import { cn } from '@/lib/utils';
import { Spinner } from '@/components/ui';
import { safeNext } from './LoginPage';

const ROLES = [
  { value: 'interviewer' as const, label: 'I run interviews', icon: Users },
  { value: 'candidate' as const, label: "I'm a candidate", icon: Code2 },
];

export function RegisterPage() {
  const register = useAuthStore((s) => s.register);
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const invited = params.get('next')?.startsWith('/join/');
  const [role, setRole] = useState<'interviewer' | 'candidate'>(invited ? 'candidate' : 'interviewer');
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    if (form.password.length < 8) return setError('Use at least 8 characters for your password.');
    setBusy(true);
    try {
      await register(form.email.trim(), form.password, form.name.trim(), role);
      toast.success('Your account is ready');
      navigate(safeNext(params.get('next')), { replace: true });
    } catch (err) {
      setError(apiError(err, 'Could not create your account'));
      setBusy(false);
    }
  }

  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [key]: e.target.value });

  return (
    <>
      <h1 className="text-3xl font-bold">Create your account</h1>
      <p className="mt-2 text-sm text-muted-foreground">Free, and it takes about a minute.</p>

      <form onSubmit={onSubmit} className="mt-8 space-y-4" noValidate>
        <fieldset>
          <legend className="label">How will you use HireSync?</legend>
          <div className="grid grid-cols-2 gap-2">
            {ROLES.map(({ value, label, icon: Icon }) => (
              <label
                key={value}
                className={cn(
                  'flex cursor-pointer flex-col items-center gap-2 rounded-xl border px-3 py-3.5 text-center text-sm font-medium transition',
                  role === value ? 'border-primary bg-accent text-accent-foreground ring-2 ring-primary/20' : 'hover:bg-muted'
                )}
              >
                <input type="radio" name="role" value={value} checked={role === value} onChange={() => setRole(value)} className="sr-only" />
                <Icon className="h-5 w-5" />
                {label}
              </label>
            ))}
          </div>
        </fieldset>

        {error && (
          <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2.5 text-sm text-destructive">{error}</p>
        )}

        <div>
          <label htmlFor="name" className="label">Full name</label>
          <input id="name" autoComplete="name" className="input" value={form.name} onChange={set('name')} required />
        </div>
        <div>
          <label htmlFor="email" className="label">Work email</label>
          <input id="email" type="email" autoComplete="email" className="input" value={form.email} onChange={set('email')} required />
        </div>
        <div>
          <label htmlFor="password" className="label">Password</label>
          <input id="password" type="password" autoComplete="new-password" className="input" value={form.password} onChange={set('password')} aria-describedby="pw-hint" required />
          <p id="pw-hint" className="mt-1.5 text-xs text-muted-foreground">At least 8 characters.</p>
        </div>
        <button type="submit" className="btn-primary w-full py-2.5" disabled={busy || !form.name || !form.email || !form.password}>
          {busy ? <Spinner /> : 'Create account'}
        </button>
      </form>

      <p className="mt-8 text-center text-sm text-muted-foreground">
        Already have an account?{' '}
        <Link to={`/login${params.get('next') ? `?next=${encodeURIComponent(params.get('next')!)}` : ''}`} className="font-semibold text-primary hover:underline">Sign in</Link>
      </p>
    </>
  );
}
