import { FormEvent, useState } from 'react';
import toast from 'react-hot-toast';
import { apiError, usersApi } from '@/lib/api';
import { useAuthStore } from '@/stores/authStore';
import { useTheme } from '@/lib/theme';
import { Avatar, PageHeader, Spinner } from '@/components/ui';
import { cn } from '@/lib/utils';

const supportedValuesOf = (Intl as unknown as { supportedValuesOf?: (key: string) => string[] }).supportedValuesOf;
const TIMEZONES: string[] = supportedValuesOf ? supportedValuesOf('timeZone') : ['UTC'];

export function SettingsPage() {
  const { user, setUser } = useAuthStore();
  const { theme, toggle } = useTheme();
  const [form, setForm] = useState({
    name: user?.name ?? '',
    bio: user?.bio ?? '',
    timezone: user?.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone,
  });
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const { data } = await usersApi.update({ name: form.name.trim(), bio: form.bio.trim(), timezone: form.timezone });
      setUser({ ...user!, ...data.user });
      toast.success('Profile saved');
    } catch (err) {
      toast.error(apiError(err, 'Could not save your profile'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="max-w-2xl animate-fade-up">
      <PageHeader title="Settings" description="Your profile and preferences." />

      <form onSubmit={onSubmit} className="card p-5 sm:p-6">
        <div className="mb-6 flex items-center gap-4">
          <Avatar name={form.name || user?.name || ''} className="h-14 w-14 text-base" />
          <div className="min-w-0">
            <p className="truncate font-semibold">{user?.email}</p>
            <p className="text-sm capitalize text-muted-foreground">{user?.role?.replace('_', ' ')}</p>
          </div>
        </div>
        <div className="space-y-4">
          <div>
            <label htmlFor="name" className="label">Name</label>
            <input id="name" className="input" maxLength={100} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
          </div>
          <div>
            <label htmlFor="bio" className="label">Short bio</label>
            <textarea id="bio" rows={3} className="input resize-y" maxLength={500} value={form.bio} onChange={(e) => setForm({ ...form, bio: e.target.value })} />
          </div>
          <div>
            <label htmlFor="tz" className="label">Time zone</label>
            <select id="tz" className="input" value={form.timezone} onChange={(e) => setForm({ ...form, timezone: e.target.value })}>
              {(TIMEZONES.includes(form.timezone) ? TIMEZONES : [form.timezone, ...TIMEZONES]).map((tz) => <option key={tz}>{tz}</option>)}
            </select>
          </div>
        </div>
        <div className="mt-6 flex justify-end">
          <button type="submit" className="btn-primary" disabled={busy || !form.name.trim()}>{busy ? <Spinner /> : 'Save changes'}</button>
        </div>
      </form>

      <div className="card mt-6 flex items-center justify-between gap-4 p-5 sm:p-6">
        <div>
          <h2 className="font-semibold">Appearance</h2>
          <p className="text-sm text-muted-foreground">The editor follows this theme too.</p>
        </div>
        <div className="inline-flex rounded-lg border p-1">
          {(['light', 'dark'] as const).map((t) => (
            <button key={t} type="button" onClick={() => theme !== t && toggle()} aria-pressed={theme === t}
              className={cn('rounded-md px-3 py-1.5 text-sm font-medium capitalize', theme === t ? 'bg-primary text-primary-foreground' : 'text-muted-foreground')}>
              {t}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
