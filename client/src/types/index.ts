export type SessionState = 'scheduled' | 'waiting' | 'live' | 'paused' | 'completed' | 'cancelled';
export type UserRole = 'candidate' | 'interviewer' | 'hiring_manager' | 'org_admin' | 'admin';

export interface UserRef {
  id: string;
  name: string;
  email: string;
  avatarUrl?: string;
}

export interface SessionFile {
  path: string;
  content: string;
  language: string;
}

export interface Question {
  id: string;
  title: string;
  description?: string;
  difficulty: 'easy' | 'medium' | 'hard';
  tags: string[];
  category?: string;
  timeEstimateMinutes?: number;
  starterCode?: Record<string, string>;
  tests?: Array<{ stdin: string; expectedStdout: string; hidden?: boolean }>;
}

export interface Session {
  id: string;
  title: string;
  language: string;
  state: SessionState;
  durationMinutes: number;
  difficulty?: string;
  inviteToken: string;
  hostUserId: UserRef | string;
  guestUserId?: UserRef | string | null;
  questionId?: Question | string | null;
  files: SessionFile[];
  scheduledAt?: string;
  startedAt?: string;
  endedAt?: string;
  createdAt: string;
}

export interface Presence {
  userId: string;
  name: string;
  role: 'host' | 'guest';
}

export interface ChatMessage {
  id: string;
  userId: string;
  name: string;
  message: string;
  timestamp: string;
}

export interface RunResult {
  stdout: string;
  stderr: string;
  exitCode: number;
  executionTimeMs: number;
  status: 'completed' | 'timeout' | 'error';
  name?: string;
}

export const refId = (ref: UserRef | Question | string | null | undefined): string | undefined =>
  ref == null ? undefined : typeof ref === 'string' ? ref : ref.id;
