import mongoose, { Document, Schema } from 'mongoose';

export interface IOrganization extends Document {
  _id: mongoose.Types.ObjectId;
  name: string;
  slug: string;
  plan: 'free' | 'pro' | 'enterprise';
  admins: mongoose.Types.ObjectId[];
  billingInfo: {
    email?: string;
    stripeCustomerId?: string;
    subscriptionId?: string;
  };
  ssoConfig?: {
    enabled: boolean;
    provider: 'saml' | 'oidc';
    issuer?: string;
    entryPoint?: string;
    certificate?: string;
    clientId?: string;
    clientSecret?: string;
  };
  scimConfig?: {
    enabled: boolean;
    token?: string;
  };
  quotas: {
    maxSessions: number;
    maxRecordingMinutes: number;
    maxConcurrentRuns: number;
    maxStorageGb: number;
  };
  usage: {
    sessions: number;
    recordingMinutes: number;
    storageGb: number;
  };
  branding?: {
    logoUrl?: string;
    primaryColor?: string;
    emailFooter?: string;
  };
  retentionDays: number;
  createdAt: Date;
  updatedAt: Date;
}

const organizationSchema = new Schema<IOrganization>(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      match: /^[a-z0-9-]+$/,
    },
    plan: {
      type: String,
      enum: ['free', 'pro', 'enterprise'],
      default: 'free',
    },
    admins: [
      {
        type: Schema.Types.ObjectId,
        ref: 'User',
      },
    ],
    billingInfo: {
      email: String,
      stripeCustomerId: String,
      subscriptionId: String,
    },
    ssoConfig: {
      enabled: { type: Boolean, default: false },
      provider: {
        type: String,
        enum: ['saml', 'oidc'],
      },
      issuer: String,
      entryPoint: String,
      certificate: String,
      clientId: String,
      clientSecret: String,
    },
    scimConfig: {
      enabled: { type: Boolean, default: false },
      token: String,
    },
    quotas: {
      maxSessions: { type: Number, default: 50 },
      maxRecordingMinutes: { type: Number, default: 300 },
      maxConcurrentRuns: { type: Number, default: 5 },
      maxStorageGb: { type: Number, default: 5 },
    },
    usage: {
      sessions: { type: Number, default: 0 },
      recordingMinutes: { type: Number, default: 0 },
      storageGb: { type: Number, default: 0 },
    },
    branding: {
      logoUrl: String,
      primaryColor: String,
      emailFooter: String,
    },
    retentionDays: {
      type: Number,
      default: 90,
    },
  },
  {
    timestamps: true,
  }
);

organizationSchema.index({ slug: 1 });

export const Organization = mongoose.model<IOrganization>(
  'Organization',
  organizationSchema
);
