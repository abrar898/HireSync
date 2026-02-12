import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Plus, Video, Clock, CheckCircle, Calendar } from 'lucide-react';
import { sessionsApi } from '@/lib/api';
import { useAuthStore } from '@/stores/authStore';
import { formatRelativeTime, SESSION_STATUS_LABELS, SESSION_STATUS_COLORS } from '@/lib/utils';
import { cn } from '@/lib/utils';
import type { Session } from '@/types';

export function DashboardPage() {
  const { user } = useAuthStore();

  const { data: recentSessions, isLoading } = useQuery({
    queryKey: ['sessions', 'recent'],
    queryFn: () => sessionsApi.list({ limit: 5 }),
    select: (res) => (res.data.sessions || res.data.data || []) as Session[],
  });

  const { data: stats } = useQuery({
    queryKey: ['sessions', 'stats'],
    queryFn: async () => {
      const [scheduled, live, completed] = await Promise.all([
        sessionsApi.list({ state: 'scheduled', limit: 1 }),
        sessionsApi.list({ state: 'live', limit: 1 }),
        sessionsApi.list({ state: 'completed', limit: 1 }),
      ]);
      return {
        scheduled: scheduled.data.pagination?.total || 0,
        live: live.data.pagination?.total || 0,
        completed: completed.data.pagination?.total || 0,
      };
    },
  });

  return (
    <div className="p-6">
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-3xl font-bold">Welcome back, {user?.name?.split(' ')[0]}</h1>
        <p className="mt-1 text-muted-foreground">
          Here's what's happening with your interviews
        </p>
      </div>

      {/* Stats */}
      <div className="mb-8 grid gap-4 md:grid-cols-3">
        <div className="card p-6">
          <div className="flex items-center gap-4">
            <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-blue-100 text-blue-600 dark:bg-blue-900 dark:text-blue-300">
              <Calendar className="h-6 w-6" />
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Scheduled</p>
              <p className="text-2xl font-bold">{stats?.scheduled || 0}</p>
            </div>
          </div>
        </div>
        <div className="card p-6">
          <div className="flex items-center gap-4">
            <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-green-100 text-green-600 dark:bg-green-900 dark:text-green-300">
              <Video className="h-6 w-6" />
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Live Now</p>
              <p className="text-2xl font-bold">{stats?.live || 0}</p>
            </div>
          </div>
        </div>
        <div className="card p-6">
          <div className="flex items-center gap-4">
            <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-purple-100 text-purple-600 dark:bg-purple-900 dark:text-purple-300">
              <CheckCircle className="h-6 w-6" />
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Completed</p>
              <p className="text-2xl font-bold">{stats?.completed || 0}</p>
            </div>
          </div>
        </div>
      </div>

      {/* Quick Actions */}
      <div className="mb-8">
        <h2 className="mb-4 text-lg font-semibold">Quick Actions</h2>
        <div className="flex flex-wrap gap-4">
          <Link to="/sessions/new" className="btn-primary">
            <Plus className="mr-2 h-4 w-4" />
            New Interview
          </Link>
          <Link to="/questions" className="btn-outline">
            Browse Questions
          </Link>
        </div>
      </div>

      {/* Recent Sessions */}
      <div>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold">Recent Sessions</h2>
          <Link to="/sessions" className="text-sm text-primary hover:underline">
            View all
          </Link>
        </div>

        {isLoading ? (
          <div className="flex items-center justify-center py-8">
            <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          </div>
        ) : recentSessions?.length === 0 ? (
          <div className="card p-8 text-center">
            <Video className="mx-auto h-12 w-12 text-muted-foreground" />
            <h3 className="mt-4 font-semibold">No sessions yet</h3>
            <p className="mt-2 text-sm text-muted-foreground">
              Create your first interview session to get started
            </p>
            <Link to="/sessions/new" className="btn-primary mt-4 inline-flex">
              <Plus className="mr-2 h-4 w-4" />
              Create Session
            </Link>
          </div>
        ) : (
          <div className="space-y-3">
            {recentSessions?.map((session) => (
              <Link
                key={session.id}
                to={`/session/${session.id}`}
                className="card block p-4 transition-colors hover:bg-accent"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-4">
                    <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
                      <Video className="h-5 w-5" />
                    </div>
                    <div>
                      <p className="font-medium">
                        {session.language.charAt(0).toUpperCase() +
                          session.language.slice(1)}{' '}
                        Interview
                      </p>
                      <div className="flex items-center gap-2 text-sm text-muted-foreground">
                        <Clock className="h-3 w-3" />
                        {formatRelativeTime(session.createdAt)}
                      </div>
                    </div>
                  </div>
                  <span
                    className={cn(
                      'badge',
                      SESSION_STATUS_COLORS[session.state]
                    )}
                  >
                    {SESSION_STATUS_LABELS[session.state]}
                  </span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
