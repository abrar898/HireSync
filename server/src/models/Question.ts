import mongoose, { Document, Schema } from 'mongoose';

export interface ITestCase {
  stdin: string;
  expectedStdout: string;
  hidden: boolean;
  weight: number;
}

export interface IQuestion extends Document {
  _id: mongoose.Types.ObjectId;
  orgId?: mongoose.Types.ObjectId;
  title: string;
  description: string;
  starterCode: Record<string, string>; // language -> code
  canonicalSolution?: Record<string, string>;
  tests: ITestCase[];
  difficulty: 'easy' | 'medium' | 'hard';
  tags: string[];
  category: string;
  timeEstimateMinutes: number;
  createdBy: mongoose.Types.ObjectId;
  isPublic: boolean;
  version: number;
  createdAt: Date;
  updatedAt: Date;
}

const testCaseSchema = new Schema<ITestCase>(
  {
    stdin: { type: String, default: '' },
    expectedStdout: { type: String, required: true },
    hidden: { type: Boolean, default: false },
    weight: { type: Number, default: 1 },
  },
  { _id: false }
);

const questionSchema = new Schema<IQuestion>(
  {
    orgId: {
      type: Schema.Types.ObjectId,
      ref: 'Organization',
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },
    description: {
      type: String,
      required: true,
      maxlength: 10000,
    },
    starterCode: {
      type: Map,
      of: String,
      default: {},
    },
    canonicalSolution: {
      type: Map,
      of: String,
    },
    tests: [testCaseSchema],
    difficulty: {
      type: String,
      enum: ['easy', 'medium', 'hard'],
      default: 'medium',
      index: true,
    },
    tags: {
      type: [String],
      index: true,
    },
    category: {
      type: String,
      default: 'algorithms',
      index: true,
    },
    timeEstimateMinutes: {
      type: Number,
      default: 30,
      min: 5,
      max: 180,
    },
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    isPublic: {
      type: Boolean,
      default: false,
      index: true,
    },
    version: {
      type: Number,
      default: 1,
    },
  },
  {
    timestamps: true,
  }
);

// Text index for search
questionSchema.index({ title: 'text', description: 'text', tags: 'text' });

export const Question = mongoose.model<IQuestion>('Question', questionSchema);
