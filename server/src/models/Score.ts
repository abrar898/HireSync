import mongoose, { Document, Schema } from 'mongoose';

export interface IRubricItem {
  criterion: string;
  maxScore: number;
  score: number;
  notes?: string;
}

export interface IScore extends Document {
  _id: mongoose.Types.ObjectId;
  sessionId: mongoose.Types.ObjectId;
  scorerId: mongoose.Types.ObjectId;
  candidateId: mongoose.Types.ObjectId;
  rubric: IRubricItem[];
  overallScore: number;
  maxPossibleScore: number;
  notes: string;
  recommendation: 'strong_hire' | 'hire' | 'no_hire' | 'strong_no_hire' | 'pending';
  visibleToCandidate: boolean;
  submittedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const rubricItemSchema = new Schema<IRubricItem>(
  {
    criterion: { type: String, required: true },
    maxScore: { type: Number, required: true },
    score: { type: Number, required: true },
    notes: String,
  },
  { _id: false }
);

const scoreSchema = new Schema<IScore>(
  {
    sessionId: {
      type: Schema.Types.ObjectId,
      ref: 'Session',
      required: true,
      index: true,
    },
    scorerId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    candidateId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    rubric: [rubricItemSchema],
    overallScore: {
      type: Number,
      required: true,
      min: 0,
    },
    maxPossibleScore: {
      type: Number,
      required: true,
      min: 1,
    },
    notes: {
      type: String,
      default: '',
      maxlength: 5000,
    },
    recommendation: {
      type: String,
      enum: ['strong_hire', 'hire', 'no_hire', 'strong_no_hire', 'pending'],
      default: 'pending',
    },
    visibleToCandidate: {
      type: Boolean,
      default: false,
    },
    submittedAt: Date,
  },
  {
    timestamps: true,
  }
);

// Ensure one score per scorer per session
scoreSchema.index({ sessionId: 1, scorerId: 1 }, { unique: true });

export const Score = mongoose.model<IScore>('Score', scoreSchema);
