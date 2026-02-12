import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const configSchema = z.object({
  nodeEnv: z.enum(['development', 'production', 'test']).default('development'),
  port: z.coerce.number().default(3001),

  // MongoDB
  mongodbUri: z.string().url(),

  // Redis
  redisUrl: z.string().url(),

  // JWT
  jwtSecret: z.string().min(32),
  jwtRefreshSecret: z.string().min(32),
  jwtAccessExpiry: z.string().default('15m'),
  jwtRefreshExpiry: z.string().default('7d'),

  // CORS
  corsOrigin: z.string().default('http://localhost:3000'),

  // S3/MinIO
  s3Endpoint: z.string().url(),
  s3AccessKey: z.string(),
  s3SecretKey: z.string(),
  s3Bucket: z.string().default('hiresync-recordings'),

  // Sandbox Service
  sandboxServiceUrl: z.string().url().default('http://localhost:4000'),

  // OAuth (optional)
  googleClientId: z.string().optional(),
  googleClientSecret: z.string().optional(),
  githubClientId: z.string().optional(),
  githubClientSecret: z.string().optional(),

  // TURN Server
  turnServerUrl: z.string().optional(),
  turnUsername: z.string().optional(),
  turnPassword: z.string().optional(),

  // Sentry
  sentryDsn: z.string().optional(),
});

const envConfig = {
  nodeEnv: process.env.NODE_ENV,
  port: process.env.PORT,
  mongodbUri: process.env.MONGODB_URI,
  redisUrl: process.env.REDIS_URL,
  jwtSecret: process.env.JWT_SECRET,
  jwtRefreshSecret: process.env.JWT_REFRESH_SECRET,
  jwtAccessExpiry: process.env.JWT_ACCESS_EXPIRY,
  jwtRefreshExpiry: process.env.JWT_REFRESH_EXPIRY,
  corsOrigin: process.env.CORS_ORIGIN,
  s3Endpoint: process.env.S3_ENDPOINT,
  s3AccessKey: process.env.S3_ACCESS_KEY,
  s3SecretKey: process.env.S3_SECRET_KEY,
  s3Bucket: process.env.S3_BUCKET,
  sandboxServiceUrl: process.env.SANDBOX_SERVICE_URL,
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

export type Config = z.infer<typeof configSchema>;
