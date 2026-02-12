import mongoose, { Document, Schema } from 'mongoose';

export type RunStatus = 'queued' | 'running' | 'completed' | 'failed' | 'timeout';

export interface IFileSnapshot {
  path: string;
  content: string;
}

export interface IRunJob extends Document {
  _id: mongoose.Types.ObjectId;
  sessionId: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  fileSnapshot: IFileSnapshot[];
  language: string;
  stdin: string;
  status: RunStatus;
  stdout: string;
  stderr: string;
  exitCode?: number;
  queuedAt: Date;
  startedAt?: Date;
  finishedAt?: Date;
  workerId?: string;
  resourceUsed: {
    cpuTimeMs: number;
    memoryMb: number;
    wallTimeMs: number;
  };
  testResults?: {
    passed: number;
    failed: number;
    total: number;
    details: Array<{
      name: string;
      passed: boolean;
      output?: string;
      expected?: string;
    }>;
  };
  createdAt: Date;
  updatedAt: Date;
}

const fileSnapshotSchema = new Schema<IFileSnapshot>(
  {
    path: { type: String, required: true },
    content: { type: String, required: true },
  },
  { _id: false }
);

const runJobSchema = new Schema<IRunJob>(
  {
    sessionId: {
      type: Schema.Types.ObjectId,
      ref: 'Session',
      required: true,
      index: true,
    },
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    fileSnapshot: [fileSnapshotSchema],
    language: {
      type: String,
      required: true,
      enum: ['javascript', 'typescript', 'python', 'java', 'cpp', 'go', 'rust'],
    },
    stdin: {
      type: String,
      default: '',
    },
    status: {
      type: String,
      enum: ['queued', 'running', 'completed', 'failed', 'timeout'],
      default: 'queued',
      index: true,
    },
    stdout: {
      type: String,
      default: '',
      maxlength: 100000,
    },
    stderr: {
      type: String,
      default: '',
      maxlength: 100000,
    },
    exitCode: Number,
    queuedAt: {
      type: Date,
      default: Date.now,
    },
    startedAt: Date,
    finishedAt: Date,
    workerId: String,
    resourceUsed: {
      cpuTimeMs: { type: Number, default: 0 },
      memoryMb: { type: Number, default: 0 },
      wallTimeMs: { type: Number, default: 0 },
    },
    testResults: {
      passed: Number,
      failed: Number,
      total: Number,
      details: [
        {
          name: String,
          passed: Boolean,
          output: String,
          expected: String,
        },
      ],
    },
  },
  {
    timestamps: true,
  }
);

// Index for job queue processing
runJobSchema.index({ status: 1, queuedAt: 1 });

export const RunJob = mongoose.model<IRunJob>('RunJob', runJobSchema);
