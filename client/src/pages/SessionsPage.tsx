import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Plus, Video, Search, Filter } from 'lucide-react';
import { sessionsApi } from '@/lib/api';
import { formatDate, SESSION_STATUS_LABELS, SESSION_STATUS_COLORS, cn } from '@/lib/utils';
import type { Session } from '@/types';

const statusFilters = [
  { value: '', label: 'All' },
  { value: 'scheduled', label: 'Scheduled' },
  { value: 'live', label: 'Live' },
  { value: 'completed', label: 'Completed' },
  { value: 'recorded', label: 'Recorded' },
];

export function SessionsPage() {
  const [statusFilter, setStatusFilter] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['sessions', statusFilter],
    queryFn: () =>
      sessionsApi.list({ state: statusFilter || undefined, limit: 50 }),
    select: (res) => res.data,
  });

  const sessions = (data?.sessions || data?.data || []) as Session[];
  const filteredSessions = sessions.filter(
    (session) =>
      session.language.toLowerCase().includes(searchQuery.toLowerCase()) ||
      session.id.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="p-6">
      {/* Header */}
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Sessions</h1>
          <p className="text-muted-foreground">Manage your interview sessions</p>
        </div>
        <Link to="/sessions/new" className="btn-primary">
          <Plus className="mr-2 h-4 w-4" />
          New Session
        </Link>
      </div>

      {/* Filters */}
      <div className="mb-6 flex flex-wrap gap-4">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            type="text"
            placeholder="Search sessions..."
            className="input pl-10"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>
        <div className="flex items-center gap-2">
          <Filter className="h-4 w-4 text-muted-foreground" />
          <select
            className="input w-40"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            {statusFilters.map((filter) => (
              <option key={filter.value} value={filter.value}>
                {filter.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Sessions List */}
      {isLoading ? (
        <div className="flex items-center justify-center py-12">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
        </div>
      ) : filteredSessions.length === 0 ? (
        <div className="card p-12 text-center">
          <Video className="mx-auto h-12 w-12 text-muted-foreground" />
          <h3 className="mt-4 text-lg font-semibold">No sessions found</h3>
          <p className="mt-2 text-muted-foreground">
            {searchQuery || statusFilter
              ? 'Try adjusting your filters'
              : 'Create your first session to get started'}
          </p>
          {!searchQuery && !statusFilter && (
            <Link to="/sessions/new" className="btn-primary mt-4 inline-flex">
              <Plus className="mr-2 h-4 w-4" />
              Create Session
            </Link>
          )}
        </div>
      ) : (
        <div className="card overflow-hidden">
          <table className="w-full">
            <thead className="border-b bg-muted/50">
              <tr>
                <th className="px-4 py-3 text-left text-sm font-medium">
                  Language
                </th>
                <th className="px-4 py-3 text-left text-sm font-medium">
                  Status
                </th>
                <th className="px-4 py-3 text-left text-sm font-medium">
                  Duration
                </th>
                <th className="px-4 py-3 text-left text-sm font-medium">
                  Created
                </th>
                <th className="px-4 py-3 text-right text-sm font-medium">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {filteredSessions.map((session) => (
                <tr key={session.id} className="hover:bg-muted/50">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <div className="flex h-8 w-8 items-center justify-center rounded bg-primary/10 text-primary">
                        <Video className="h-4 w-4" />
                      </div>
                      <span className="font-medium capitalize">
                        {session.language}
                      </span>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={cn('badge', SESSION_STATUS_COLORS[session.state])}
                    >
                      {SESSION_STATUS_LABELS[session.state]}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">
                    {session.durationMin} min
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">
                    {formatDate(session.createdAt)}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Link
                      to={`/session/${session.id}`}
                      className="btn-ghost btn-sm"
                    >
                      {session.state === 'live' ? 'Join' : 'View'}
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
