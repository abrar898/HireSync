export type SessionState =
  | 'scheduled'
  | 'live'
  | 'paused'
  | 'completed'
  | 'recorded'
  | 'cancelled';

export type UserRole =
  | 'candidate'
  | 'interviewer'
  | 'admin'
  | 'hiring_manager'
  | 'org_admin';

export interface User {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  orgId?: string;
  avatarUrl?: string;
  timezone?: string;
  skills?: string[];
  bio?: string;
  createdAt: string;
  lastSeen?: string;
}

export interface Organization {
  id: string;
  name: string;
  plan: 'free' | 'pro' | 'enterprise';
  createdAt: string;
  memberCount?: number;
}

export interface Session {
  id: string;
  orgId?: string;
  hostUserId: string;
  guestUserId?: string;
  language: string;
  templateId?: string;
  questionId?: string;
  difficulty?: string;
  state: SessionState;
  durationMin: number;
  scheduledAt?: string;
  startedAt?: string;
  endedAt?: string;
  inviteToken: string;
  recordingUrl?: string;
  transcriptUrl?: string;
  createdAt: string;

  // Populated fields
  host?: User;
  guest?: User;
  question?: Question;
}

export interface Question {
  id: string;
  title: string;
  description: string;
  canonicalSolution?: string;
  tests?: TestCase[];
  difficulty: 'easy' | 'medium' | 'hard';
  tags: string[];
  createdBy: string;
  isPublic: boolean;
  version: number;
  createdAt: string;
}

export interface TestCase {
  stdin: string;
  expected: string;
  hidden?: boolean;
}

export interface RunJob {
  id: string;
  sessionId: string;
  fileSnapshot: FileSnapshot[];
  language: string;
  stdin?: string;
  status: RunStatus;
  stdout?: string;
  stderr?: string;
  exitCode?: number;
  startedAt?: string;
  finishedAt?: string;
  executionTimeMs?: number;
}

export type RunStatus = 'queued' | 'running' | 'completed' | 'error' | 'timeout';

export interface FileSnapshot {
  path: string;
  content: string;
}

export interface Score {
  id: string;
  sessionId: string;
  scorerId: string;
  rubric: RubricItem[];
  totalScore: number;
  notes?: string;
  createdAt: string;
  visibleToCandidate: boolean;
}

export interface RubricItem {
  name: string;
  maxScore: number;
  score: number;
  notes?: string;
}

export interface AuditLog {
  id: string;
  orgId: string;
  actorId: string;
  action: string;
  target: string;
  metadata?: Record<string, unknown>;
  timestamp: string;
}

export interface Webhook {
  id: string;
  orgId: string;
  url: string;
  events: string[];
  status: 'active' | 'inactive';
  createdAt: string;
}

// Session-specific types
export interface Participant {
  id: string;
  name: string;
  role: UserRole;
  isHost: boolean;
  avatarUrl?: string;
  cursorColor?: string;
}

export interface FileState {
  path: string;
  content: string;
  language: string;
}

export interface RunResult {
  jobId: string;
  status: RunStatus;
  stdout: string;
  stderr: string;
  exitCode: number;
  executionTimeMs: number;
}

export interface CursorPosition {
  userId: string;
  fileIndex: number;
  position: {
    line: number;
    column: number;
  };
  selection?: {
    start: { line: number; column: number };
    end: { line: number; column: number };
  };
}

// API response types
export interface PaginatedResponse<T> {
  data: T[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface ApiError {
  message: string;
  code?: string;
  details?: Record<string, string[]>;
}
