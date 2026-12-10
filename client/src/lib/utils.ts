import { type ClassValue, clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatDuration(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  const mm = String(m).padStart(h ? 2 : 1, '0');
  return h ? `${h}:${mm}:${String(s).padStart(2, '0')}` : `${mm}:${String(s).padStart(2, '0')}`;
}

export function formatDate(date: string | Date): string {
  return new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(new Date(date));
}

export function formatRelativeTime(date: string | Date): string {
  const diff = (Date.now() - new Date(date).getTime()) / 1000;
  const future = diff < 0;
  const abs = Math.abs(diff);
  const fmt = (n: number, unit: string) => (future ? `in ${Math.floor(n)}${unit}` : `${Math.floor(n)}${unit} ago`);
  if (abs < 60) return future ? 'soon' : 'just now';
  if (abs < 3600) return fmt(abs / 60, 'm');
  if (abs < 86400) return fmt(abs / 3600, 'h');
  if (abs < 604800) return fmt(abs / 86400, 'd');
  return formatDate(date);
}

export function getInitials(name = ''): string {
  return name.split(/\s+/).filter(Boolean).map((p) => p[0]).join('').toUpperCase().slice(0, 2) || '?';
}

export function inviteLink(token: string): string {
  return `${window.location.origin}/join/${token}`;
}

export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export const LANGUAGES = [
  { value: 'javascript', label: 'JavaScript', ext: 'js', runsInBrowser: true },
  { value: 'typescript', label: 'TypeScript', ext: 'ts', runsInBrowser: true },
  { value: 'python', label: 'Python', ext: 'py', runsInBrowser: true },
  { value: 'java', label: 'Java', ext: 'java', runsInBrowser: false },
  { value: 'cpp', label: 'C++', ext: 'cpp', runsInBrowser: false },
  { value: 'go', label: 'Go', ext: 'go', runsInBrowser: false },
  { value: 'rust', label: 'Rust', ext: 'rs', runsInBrowser: false },
] as const;

export const languageLabel = (value: string) => LANGUAGES.find((l) => l.value === value)?.label ?? value;

export const STATE_META: Record<string, { label: string; className: string; dot: string }> = {
  scheduled: { label: 'Scheduled', className: 'bg-sky-500/10 text-sky-700 dark:text-sky-300', dot: 'bg-sky-500' },
  waiting: { label: 'Ready', className: 'bg-amber-500/10 text-amber-700 dark:text-amber-300', dot: 'bg-amber-500' },
  live: { label: 'Live', className: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300', dot: 'bg-emerald-500 animate-pulse' },
  paused: { label: 'Paused', className: 'bg-orange-500/10 text-orange-700 dark:text-orange-300', dot: 'bg-orange-500' },
  completed: { label: 'Completed', className: 'bg-muted text-muted-foreground', dot: 'bg-muted-foreground' },
  cancelled: { label: 'Cancelled', className: 'bg-rose-500/10 text-rose-700 dark:text-rose-300', dot: 'bg-rose-500' },
};

export const DIFFICULTY_META: Record<string, string> = {
  easy: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
  medium: 'bg-amber-500/10 text-amber-700 dark:text-amber-300',
  hard: 'bg-rose-500/10 text-rose-700 dark:text-rose-300',
};
