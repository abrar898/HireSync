// ============================================
// HireSync Shared Types
// ============================================

// User types
export type UserRole =
  | 'candidate'
  | 'interviewer'
  | 'admin'
  | 'hiring_manager'
  | 'org_admin';

export interface User {
  id: string;
  orgId?: string;
  email: string;
  name: string;
  role: UserRole;
  avatarUrl?: string;
  timezone?: string;
  skills?: string[];
  bio?: string;
  publicPortfolio?: string;
  createdAt: Date;
  lastSeen?: Date;
}

// Organization types
export type PlanType = 'free' | 'pro' | 'enterprise';

export interface Organization {
  id: string;
  name: string;
  plan: PlanType;
  billingInfo?: BillingInfo;
  ssoConfig?: SSOConfig;
  scimConfig?: SCIMConfig;
  admins: string[];
  createdAt: Date;
}

export interface BillingInfo {
  customerId?: string;
  subscriptionId?: string;
  currentPeriodEnd?: Date;
}

export interface SSOConfig {
  enabled: boolean;
  provider: 'saml' | 'oidc';
  metadata?: string;
  issuer?: string;
  ssoUrl?: string;
  certificate?: string;
}

export interface SCIMConfig {
  enabled: boolean;
  token?: string;
  endpoint?: string;
}

// Session types
export type SessionState =
  | 'scheduled'
  | 'live'
  | 'paused'
  | 'completed'
  | 'recorded'
  | 'cancelled';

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
  scheduledAt?: Date;
  startedAt?: Date;
  endedAt?: Date;
  inviteToken: string;
  files: SessionFile[];
  recordingUrl?: string;
  transcriptUrl?: string;
  vectorId?: string;
  tags?: string[];
  createdAt: Date;
}

export interface SessionFile {
  path: string;
  content: string;
  language: string;
}

// Question types
export type Difficulty = 'easy' | 'medium' | 'hard';

export interface Question {
  id: string;
  title: string;
  description: string;
  canonicalSolution?: string;
  tests?: TestCase[];
  difficulty: Difficulty;
  tags: string[];
  createdBy: string;
  isPublic: boolean;
  version: number;
  createdAt: Date;
}

export interface TestCase {
  stdin: string;
  expected: string;
  hidden?: boolean;
  description?: string;
}

// Run job types
export type RunStatus = 'queued' | 'running' | 'completed' | 'error' | 'timeout';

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
  startedAt?: Date;
  finishedAt?: Date;
  workerId?: string;
  resourceUsed?: ResourceUsage;
}

export interface FileSnapshot {
  path: string;
  content: string;
}

export interface ResourceUsage {
  cpuMs: number;
  memoryMb: number;
}

// Score types
export interface Score {
  id: string;
  sessionId: string;
  scorerId: string;
  rubric: RubricItem[];
  totalScore: number;
  notes?: string;
  createdAt: Date;
  visibleToCandidate: boolean;
}

export interface RubricItem {
  name: string;
  maxScore: number;
  score: number;
  notes?: string;
}

// Audit log types
export type AuditAction =
  | 'user.created'
  | 'user.updated'
  | 'user.deleted'
  | 'session.created'
  | 'session.started'
  | 'session.ended'
  | 'session.cancelled'
  | 'score.created'
  | 'score.updated'
  | 'org.settings.updated'
  | 'webhook.created'
  | 'webhook.deleted'
  | 'sso.configured'
  | 'scim.configured';

export interface AuditLog {
  id: string;
  orgId: string;
  actorId: string;
  action: AuditAction;
  target: string;
  metadata?: Record<string, unknown>;
  timestamp: Date;
}

// Webhook types
export type WebhookEvent =
  | 'session.created'
  | 'session.started'
  | 'session.completed'
  | 'run.completed'
  | 'recording.available'
  | 'score.created';

export interface Webhook {
  id: string;
  orgId: string;
  url: string;
  events: WebhookEvent[];
  secret: string;
  status: 'active' | 'inactive';
  createdAt: Date;
}

export interface WebhookPayload {
  event: WebhookEvent;
  timestamp: string;
  payload: Record<string, unknown>;
  signature: string;
}

// Socket event types
export interface SocketEvents {
  // Client to server
  'session:join': { sessionId: string; userId: string };
  'session:leave': { sessionId: string };
  'session:ready': { sessionId: string };

  'editor:update': {
    sessionId: string;
    fileIndex: number;
    changes: unknown;
  };
  'editor:cursor': {
    sessionId: string;
    fileIndex: number;
    position: CursorPosition;
    selection?: Selection;
  };
  'editor:file-change': {
    sessionId: string;
    activeFileIndex: number;
  };

  'webrtc:offer': {
    sessionId: string;
    targetUserId: string;
    offer: RTCSessionDescriptionInit;
  };
  'webrtc:answer': {
    sessionId: string;
    targetUserId: string;
    answer: RTCSessionDescriptionInit;
  };
  'webrtc:ice-candidate': {
    sessionId: string;
    targetUserId: string;
    candidate: RTCIceCandidateInit;
  };

  'run:start': {
    sessionId: string;
    files: FileSnapshot[];
    stdin?: string;
  };

  // Server to client
  'session:participant-joined': {
    participant: { id: string; name: string; role: string };
  };
  'session:participant-left': { participantId: string };
  'session:state-change': { status: SessionState };

  'editor:remote-update': {
    userId: string;
    fileIndex: number;
    changes: unknown;
  };
  'editor:remote-cursor': {
    userId: string;
    fileIndex: number;
    position: CursorPosition;
    selection?: Selection;
  };

  'webrtc:remote-offer': {
    userId: string;
    offer: RTCSessionDescriptionInit;
  };
  'webrtc:remote-answer': {
    userId: string;
    answer: RTCSessionDescriptionInit;
  };
  'webrtc:remote-ice-candidate': {
    userId: string;
    candidate: RTCIceCandidateInit;
  };

  'run:result': {
    jobId: string;
    status: RunStatus;
    stdout: string;
    stderr: string;
    exitCode: number;
    executionTimeMs: number;
  };
}

export interface CursorPosition {
  line: number;
  column: number;
}

export interface Selection {
  start: CursorPosition;
  end: CursorPosition;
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
  error: string;
  message: string;
  code?: string;
  details?: Record<string, string[]>;
}

// Constants
export const SUPPORTED_LANGUAGES = [
  'javascript',
  'typescript',
  'python',
  'java',
  'cpp',
  'c',
  'go',
  'rust',
  'ruby',
  'php',
] as const;

export type SupportedLanguage = (typeof SUPPORTED_LANGUAGES)[number];

export const LANGUAGE_EXTENSIONS: Record<SupportedLanguage, string> = {
  javascript: 'js',
  typescript: 'ts',
  python: 'py',
  java: 'java',
  cpp: 'cpp',
  c: 'c',
  go: 'go',
  rust: 'rs',
  ruby: 'rb',
  php: 'php',
};
