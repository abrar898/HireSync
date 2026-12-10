import { Link } from 'react-router-dom';
import { ArrowRight, Copy } from 'lucide-react';
import toast from 'react-hot-toast';
import type { Session, UserRef } from '@/types';
import { copyToClipboard, formatDate, formatRelativeTime, inviteLink, languageLabel } from '@/lib/utils';
import { Avatar, StateBadge } from '@/components/ui';

export const isOpen = (s: Session) => ['scheduled', 'waiting', 'live', 'paused'].includes(s.state);

export function partnerOf(session: Session, userId?: string): UserRef | null {
  const host = typeof session.hostUserId === 'object' ? session.hostUserId : null;
  const guest = session.guestUserId && typeof session.guestUserId === 'object' ? session.guestUserId : null;
  return host?.id === userId ? guest : host;
}

function when(s: Session) {
  if (s.state === 'completed' && s.endedAt) return `Ended ${formatRelativeTime(s.endedAt)}`;
  if (s.scheduledAt && s.state === 'scheduled') return formatDate(s.scheduledAt);
  return `Created ${formatRelativeTime(s.createdAt)}`;
}

export function SessionRow({ session, userId }: { session: Session; userId?: string }) {
  const partner = partnerOf(session, userId);
  const isHost = typeof session.hostUserId === 'object' && session.hostUserId.id === userId;

  const copy = async () => {
    const ok = await copyToClipboard(inviteLink(session.inviteToken));
    if (ok) toast.success('Invite link copied');
    else toast.error('Could not copy the link');
  };

  return (
    <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:gap-4">
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-accent font-mono text-xs font-bold text-accent-foreground">
          {languageLabel(session.language).slice(0, 2).toUpperCase()}
        </span>
        <div className="min-w-0">
          <Link to={`/session/${session.id}`} className="block truncate font-semibold hover:text-primary">{session.title}</Link>
          <p className="truncate text-xs text-muted-foreground">
            {languageLabel(session.language)} · {session.durationMinutes} min · {when(session)}
          </p>
        </div>
      </div>

      <div className="flex items-center justify-between gap-3 sm:justify-end">
        <div className="flex items-center gap-2 sm:w-40">
          {partner ? (
            <>
              <Avatar name={partner.name} className="h-7 w-7 text-[10px]" />
              <span className="truncate text-sm">{partner.name}</span>
            </>
          ) : (
            <span className="text-sm text-muted-foreground">{isHost ? 'No candidate yet' : ''}</span>
          )}
        </div>
        <div className="sm:w-24"><StateBadge state={session.state} /></div>
        <div className="flex items-center gap-1">
          {isHost && isOpen(session) && (
            <button type="button" onClick={copy} className="btn-ghost btn-icon" aria-label="Copy invite link" title="Copy invite link">
              <Copy className="h-4 w-4" />
            </button>
          )}
          {isOpen(session) ? (
            <Link to={`/session/${session.id}`} className="btn-outline btn-sm">
              {session.state === 'live' ? 'Rejoin' : 'Open room'} <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          ) : (
            <Link to={`/session/${session.id}`} className="btn-ghost btn-sm">View</Link>
          )}
        </div>
      </div>
    </div>
  );
}
