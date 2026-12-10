import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { ArrowRight, BookOpen, CalendarClock, CheckCircle2, Plus, Radio, Video } from 'lucide-react';
import { sessionsApi } from '@/lib/api';
import { canHost, useAuthStore } from '@/stores/authStore';
import type { Session } from '@/types';
import { EmptyState, PageSpinner } from '@/components/ui';
import { isOpen, SessionRow } from '@/components/SessionRow';

export function DashboardPage() {
  const user = useAuthStore((s) => s.user);
  const host = canHost(user?.role);

  const { data: sessions = [], isLoading } = useQuery({
    queryKey: ['sessions', 'all'],
    queryFn: () => sessionsApi.list({ limit: 100 }),
    select: (res) => (res.data.sessions ?? []) as Session[],
  });

  const open = sessions.filter(isOpen);
  const stats = [
    { label: 'Ready or live', value: sessions.filter((s) => ['waiting', 'live', 'paused'].includes(s.state)).length, icon: Radio, tone: 'text-emerald-600 dark:text-emerald-400' },
    { label: 'Scheduled', value: sessions.filter((s) => s.state === 'scheduled').length, icon: CalendarClock, tone: 'text-sky-600 dark:text-sky-400' },
    { label: 'Completed', value: sessions.filter((s) => s.state === 'completed').length, icon: CheckCircle2, tone: 'text-muted-foreground' },
  ];
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';

  return (
    <div className="animate-fade-up">
      <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="eyebrow">{greeting}</p>
          <h1 className="mt-2 text-2xl font-bold sm:text-3xl">{user?.name?.split(' ')[0]}, {host ? "here's your interview loop." : 'here are your interviews.'}</h1>
        </div>
        {host && (
          <Link to="/sessions/new" className="btn-primary"><Plus className="h-4 w-4" /> New interview</Link>
        )}
      </div>

      <div className="grid grid-cols-3 gap-3 sm:gap-4">
        {stats.map(({ label, value, icon: Icon, tone }) => (
          <div key={label} className="card p-4 sm:p-5">
            <Icon className={`h-5 w-5 ${tone}`} />
            <p className="mt-3 font-display text-2xl font-bold sm:text-3xl">{isLoading ? '–' : value}</p>
            <p className="mt-0.5 text-xs text-muted-foreground sm:text-sm">{label}</p>
          </div>
        ))}
      </div>

      <section className="mt-10">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-semibold">Upcoming and open</h2>
          <Link to="/sessions" className="text-sm font-medium text-primary hover:underline">All interviews</Link>
        </div>
        {isLoading ? (
          <PageSpinner />
        ) : open.length === 0 ? (
          <EmptyState
            icon={<Video className="h-5 w-5" />}
            title={host ? 'No open interviews' : 'Nothing scheduled'}
            action={host ? <Link to="/sessions/new" className="btn-primary"><Plus className="h-4 w-4" /> Create an interview</Link> : undefined}
          >
            {host ? 'Create one and send the invite link to your candidate.' : 'When an interviewer sends you an invite link, the interview shows up here.'}
          </EmptyState>
        ) : (
          <div className="card divide-y overflow-hidden">
            {open.slice(0, 6).map((s) => <SessionRow key={s.id} session={s} userId={user?.id} />)}
          </div>
        )}
      </section>

      {host && (
        <Link to="/questions" className="card group mt-6 flex items-center gap-4 p-5 transition hover:border-primary/40">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-accent text-accent-foreground"><BookOpen className="h-5 w-5" /></span>
          <span className="flex-1">
            <span className="block font-semibold">Browse the question bank</span>
            <span className="block text-sm text-muted-foreground">Start an interview from a problem with starter code in each language.</span>
          </span>
          <ArrowRight className="h-4 w-4 text-muted-foreground transition group-hover:translate-x-0.5 group-hover:text-primary" />
        </Link>
      )}
    </div>
  );
}
