import { Link } from 'react-router-dom';
import { cn } from '@/lib/utils';

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn('h-8 w-8 shrink-0', className)} aria-hidden="true">
      <rect width="32" height="32" rx="8" className="fill-primary" />
      <path d="M11 10l-5 6 5 6M21 10l5 6-5 6" fill="none" className="stroke-primary-foreground" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="16" cy="16" r="2.6" className="fill-signal" />
    </svg>
  );
}

export function Logo({ to = '/', className }: { to?: string; className?: string }) {
  return (
    <Link to={to} className={cn('flex items-center gap-2.5', className)} aria-label="HireSync home">
      <LogoMark />
      <span className="font-display text-lg font-bold tracking-tight">HireSync</span>
    </Link>
  );
}

export const DEMO_PASSWORD = 'password123';
export const DEMO_ACCOUNTS = [
  { email: 'interviewer@hiresync.dev', label: 'Interviewer', name: 'Sarah Chen', blurb: 'Create interviews, pick questions, run the room' },
  { email: 'candidate@hiresync.dev', label: 'Candidate', name: 'Alex Johnson', blurb: 'Join the demo interview and solve Two Sum' },
] as const;
