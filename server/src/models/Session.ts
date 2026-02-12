import mongoose, { Document, Schema } from 'mongoose';
import { nanoid } from 'nanoid';

export type SessionState =
  | 'scheduled'
  | 'waiting'
  | 'live'
  | 'paused'
  | 'completed'
  | 'cancelled';

export interface ISessionFile {
  path: string;
  content: string;
  language: string;
}

export interface ISession extends Document {
  _id: mongoose.Types.ObjectId;
  orgId?: mongoose.Types.ObjectId;
  hostUserId: mongoose.Types.ObjectId;
  guestUserId?: mongoose.Types.ObjectId;
  title: string;
  language: string;
  durationMinutes: number;
  templateId?: mongoose.Types.ObjectId;
  questionId?: mongoose.Types.ObjectId;
  difficulty: 'easy' | 'medium' | 'hard';
  state: SessionState;
  inviteToken: string;
  inviteExpiresAt: Date;
  scheduledAt?: Date;
  startedAt?: Date;
  endedAt?: Date;
  files: ISessionFile[];
  recordingUrl?: string;
  transcriptUrl?: string;
  vectorId?: string;
  tags: string[];
  calendarEventId?: string;
  metadata: Record<string, unknown>;
  createdAt: Date;
  updatedAt: Date;
}

const sessionFileSchema = new Schema<ISessionFile>(
  {
    path: { type: String, required: true },
    content: { type: String, default: '' },
    language: { type: String, required: true },
  },
  { _id: false }
);

const sessionSchema = new Schema<ISession>(
  {
    orgId: {
      type: Schema.Types.ObjectId,
      ref: 'Organization',
      index: true,
    },
    hostUserId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    guestUserId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },
    language: {
      type: String,
      required: true,
      enum: ['javascript', 'typescript', 'python', 'java', 'cpp', 'c', 'go', 'rust', 'ruby', 'php'],
      default: 'javascript',
    },
    durationMinutes: {
      type: Number,
      required: true,
      min: 15,
      max: 180,
      default: 60,
    },
    templateId: {
      type: Schema.Types.ObjectId,
      ref: 'Question',
    },
    questionId: {
      type: Schema.Types.ObjectId,
      ref: 'Question',
    },
    difficulty: {
      type: String,
      enum: ['easy', 'medium', 'hard'],
      default: 'medium',
    },
    state: {
      type: String,
      enum: ['scheduled', 'waiting', 'live', 'paused', 'completed', 'cancelled'],
      default: 'scheduled',
      index: true,
    },
    inviteToken: {
      type: String,
      required: true,
      unique: true,
      default: () => nanoid(21),
    },
    inviteExpiresAt: {
      type: Date,
      required: true,
      default: () => new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), // 7 days
    },
    scheduledAt: Date,
    startedAt: Date,
    endedAt: Date,
    files: [sessionFileSchema],
    recordingUrl: String,
    transcriptUrl: String,
    vectorId: String,
    tags: [String],
    calendarEventId: String,
    metadata: {
      type: Schema.Types.Mixed,
      default: {},
    },
  },
  {
    timestamps: true,
  }
);

// Compound indexes for common queries
sessionSchema.index({ hostUserId: 1, state: 1 });
sessionSchema.index({ guestUserId: 1, state: 1 });
sessionSchema.index({ inviteToken: 1 });
sessionSchema.index({ scheduledAt: 1 });

// Virtual for checking if session is joinable
sessionSchema.virtual('isJoinable').get(function () {
  return (
    ['scheduled', 'waiting', 'live', 'paused'].includes(this.state) &&
    this.inviteExpiresAt > new Date()
  );
});

export const Session = mongoose.model<ISession>('Session', sessionSchema);
