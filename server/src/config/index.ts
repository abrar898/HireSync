import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const isProduction = process.env.NODE_ENV === 'production';

// Development-only fallbacks so `npm run dev` works with nothing but MongoDB.
// Production refuses to start without real secrets (see the refine below).
const DEV_JWT_SECRET = 'dev-only-insecure-jwt-secret-change-me-0000';
const DEV_REFRESH_SECRET = 'dev-only-insecure-refresh-secret-change-0000';

const optionalString = z
  .string()
  .optional()
  .transform((v) => (v && v.trim() ? v.trim() : undefined));

const configSchema = z
  .object({
    nodeEnv: z.enum(['development', 'production', 'test']).default('development'),
    port: z.coerce.number().default(3001),

    // MongoDB (required)
    mongodbUri: z.string().min(1, 'MONGODB_URI is required'),

    // Redis (optional: without it, presence and pub/sub run in memory on one instance)
    redisUrl: optionalString,

    // JWT
    jwtSecret: z.string().min(32),
    jwtRefreshSecret: z.string().min(32),
    jwtAccessExpiry: z.string().default('15m'),
    jwtRefreshExpiry: z.string().default('7d'),

    // CORS: one origin or a comma-separated list. The first one is the public client URL.
    corsOrigins: z.array(z.string()).min(1),
    clientUrl: z.string(),

    // S3/MinIO (optional: only used for recordings)
    s3Endpoint: optionalString,
    s3AccessKey: optionalString,
    s3SecretKey: optionalString,
    s3Bucket: z.string().default('hiresync-recordings'),

    // Docker sandbox service (optional: without it, code runs in the browser)
    sandboxServiceUrl: optionalString,

    // Seed demo accounts and questions on boot (idempotent)
    seedDemo: z.boolean(),

    // OAuth (optional)
    googleClientId: optionalString,
    googleClientSecret: optionalString,
    githubClientId: optionalString,
    githubClientSecret: optionalString,

    // TURN server (optional)
    turnServerUrl: optionalString,
    turnUsername: optionalString,
    turnPassword: optionalString,

    sentryDsn: optionalString,
  })
  .refine(
    (c) => c.nodeEnv !== 'production' || (c.jwtSecret !== DEV_JWT_SECRET && c.jwtRefreshSecret !== DEV_REFRESH_SECRET),
    { message: 'JWT_SECRET and JWT_REFRESH_SECRET must be set in production' }
  );

const corsOrigins = (process.env.CORS_ORIGIN || 'http://localhost:3000')
  .split(',')
  .map((o) => o.trim().replace(/\/$/, ''))
  .filter(Boolean);

const envConfig = {
  nodeEnv: process.env.NODE_ENV,
  port: process.env.PORT,
  mongodbUri: process.env.MONGODB_URI || process.env.MONGO_URI || (isProduction ? '' : 'mongodb://127.0.0.1:27017/hiresync'),
  redisUrl: process.env.REDIS_URL,
  jwtSecret: process.env.JWT_SECRET || DEV_JWT_SECRET,
  jwtRefreshSecret: process.env.JWT_REFRESH_SECRET || DEV_REFRESH_SECRET,
  jwtAccessExpiry: process.env.JWT_ACCESS_EXPIRY,
  jwtRefreshExpiry: process.env.JWT_REFRESH_EXPIRY,
  corsOrigins,
  clientUrl: (process.env.CLIENT_URL || corsOrigins.find((o) => o !== '*') || 'http://localhost:3000').replace(/\/$/, ''),
  s3Endpoint: process.env.S3_ENDPOINT,
  s3AccessKey: process.env.S3_ACCESS_KEY,
  s3SecretKey: process.env.S3_SECRET_KEY,
  s3Bucket: process.env.S3_BUCKET,
  sandboxServiceUrl: process.env.SANDBOX_SERVICE_URL,
  seedDemo: process.env.SEED_DEMO ? process.env.SEED_DEMO !== 'false' : true,
  googleClientId: process.env.GOOGLE_CLIENT_ID,
  googleClientSecret: process.env.GOOGLE_CLIENT_SECRET,
  githubClientId: process.env.GITHUB_CLIENT_ID,
  githubClientSecret: process.env.GITHUB_CLIENT_SECRET,
  turnServerUrl: process.env.TURN_SERVER_URL,
  turnUsername: process.env.TURN_USERNAME,
  turnPassword: process.env.TURN_PASSWORD,
  sentryDsn: process.env.SENTRY_DSN,
};

export const config = configSchema.parse(envConfig);

/** CORS origin option shared by Express and Socket.IO. '*' allows any origin. */
export const corsOrigin: string[] | boolean = config.corsOrigins.includes('*') ? true : config.corsOrigins;

export type Config = z.infer<typeof configSchema>;
