import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Plus, Search, Video } from 'lucide-react';
import { sessionsApi } from '@/lib/api';
import { canHost, useAuthStore } from '@/stores/authStore';
import type { Session } from '@/types';
import { cn, languageLabel } from '@/lib/utils';
import { EmptyState, PageHeader, PageSpinner } from '@/components/ui';
import { partnerOf, SessionRow } from '@/components/SessionRow';

const FILTERS = [
  { value: 'open', label: 'Open', match: (s: Session) => ['scheduled', 'waiting', 'live', 'paused'].includes(s.state) },
  { value: 'completed', label: 'Completed', match: (s: Session) => s.state === 'completed' },
  { value: 'all', label: 'All', match: () => true },
];

export function SessionsPage() {
  const user = useAuthStore((s) => s.user);
  const [filter, setFilter] = useState('open');
  const [query, setQuery] = useState('');

  const { data: sessions = [], isLoading } = useQuery({
    queryKey: ['sessions', 'all'],
    queryFn: () => sessionsApi.list({ limit: 100 }),
    select: (res) => (res.data.sessions ?? []) as Session[],
  });

  const visible = useMemo(() => {
    const match = FILTERS.find((f) => f.value === filter)!.match;
    const q = query.trim().toLowerCase();
    return sessions.filter(match).filter((s) => {
      if (!q) return true;
      const partner = partnerOf(s, user?.id)?.name ?? '';
      return [s.title, languageLabel(s.language), partner].some((v) => v.toLowerCase().includes(q));
    });
  }, [sessions, filter, query, user?.id]);

  return (
    <div className="animate-fade-up">
      <PageHeader
        title="Interviews"
        description="Every interview you host or were invited to."
        actions={canHost(user?.role) && <Link to="/sessions/new" className="btn-primary"><Plus className="h-4 w-4" /> New interview</Link>}
      />

      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="inline-flex rounded-lg border bg-surface p-1" role="tablist" aria-label="Filter interviews">
          {FILTERS.map((f) => (
            <button
              key={f.value}
              type="button"
              role="tab"
              aria-selected={filter === f.value}
              onClick={() => setFilter(f.value)}
              className={cn('rounded-md px-3 py-1.5 text-sm font-medium transition', filter === f.value ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground')}
            >
              {f.label} <span className="ml-1 opacity-70">{sessions.filter(f.match).length}</span>
            </button>
          ))}
        </div>
        <div className="relative sm:ml-auto sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input type="search" className="input pl-9" placeholder="Search by title, language or person" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search interviews" />
        </div>
      </div>

      {isLoading ? (
        <PageSpinner />
      ) : visible.length === 0 ? (
        <EmptyState icon={<Video className="h-5 w-5" />} title={query ? 'No matches' : 'Nothing here yet'}>
          {query ? 'Try a different search.' : filter === 'completed' ? 'Finished interviews will show up here.' : 'Open interviews will show up here.'}
        </EmptyState>
      ) : (
        <div className="card divide-y overflow-hidden">
          {visible.map((s) => <SessionRow key={s.id} session={s} userId={user?.id} />)}
        </div>
      )}
    </div>
  );
}
