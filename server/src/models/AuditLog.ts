import mongoose, { Document, Schema } from 'mongoose';

export type AuditAction =
  | 'user.login'
  | 'user.logout'
  | 'user.created'
  | 'user.updated'
  | 'user.deleted'
  | 'session.created'
  | 'session.started'
  | 'session.ended'
  | 'session.cancelled'
  | 'code.executed'
  | 'score.created'
  | 'score.updated'
  | 'question.created'
  | 'question.updated'
  | 'question.deleted'
  | 'org.settings_updated'
  | 'org.sso_configured'
  | 'org.member_added'
  | 'org.member_removed'
  | 'webhook.created'
  | 'webhook.deleted'
  | 'recording.accessed'
  | 'data.exported';

export interface IAuditLog extends Document {
  _id: mongoose.Types.ObjectId;
  orgId?: mongoose.Types.ObjectId;
  actorId: mongoose.Types.ObjectId;
  actorEmail: string;
  action: AuditAction;
  target: {
    type: string;
    id?: string;
    name?: string;
  };
  metadata: Record<string, unknown>;
  ipAddress?: string;
  userAgent?: string;
  timestamp: Date;
}

const auditLogSchema = new Schema<IAuditLog>(
  {
    orgId: {
      type: Schema.Types.ObjectId,
      ref: 'Organization',
      index: true,
    },
    actorId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    actorEmail: {
      type: String,
      required: true,
    },
    action: {
      type: String,
      required: true,
      index: true,
    },
    target: {
      type: { type: String, required: true },
      id: String,
      name: String,
    },
    metadata: {
      type: Schema.Types.Mixed,
      default: {},
    },
    ipAddress: String,
    userAgent: String,
    timestamp: {
      type: Date,
      default: Date.now,
      index: true,
    },
  },
  {
    timestamps: false,
    capped: { size: 100 * 1024 * 1024, max: 1000000 }, // 100MB or 1M docs
  }
);

// Compound indexes for common queries
auditLogSchema.index({ orgId: 1, timestamp: -1 });
auditLogSchema.index({ actorId: 1, timestamp: -1 });
auditLogSchema.index({ action: 1, timestamp: -1 });

export const AuditLog = mongoose.model<IAuditLog>('AuditLog', auditLogSchema);
