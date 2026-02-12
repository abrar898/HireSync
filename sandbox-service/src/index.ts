import express, { Request, Response, NextFunction } from 'express';
import { Queue, Worker, Job } from 'bullmq';
import Redis from 'ioredis';
import { z } from 'zod';
import { config } from './config.js';
import { logger } from './utils/logger.js';
import { SandboxExecutor } from './executor/SandboxExecutor.js';
import { ContainerPool } from './executor/ContainerPool.js';

const app = express();
app.use(express.json({ limit: '5mb' }));

// Redis connection
const redis = new Redis(config.redisUrl, {
  maxRetriesPerRequest: null,
});

// Container pool for warm containers
const containerPool = new ContainerPool({
  maxPoolSize: config.maxConcurrentJobs,
  languages: ['javascript', 'python', 'java', 'cpp', 'go'],
});

// Sandbox executor
const executor = new SandboxExecutor({
  containerPool,
  timeoutMs: config.jobTimeoutMs,
  maxMemoryMb: config.maxMemoryMb,
});

// Job queue
const runQueue = new Queue('code-execution', {
  connection: redis,
  defaultJobOptions: {
    attempts: 1,
    removeOnComplete: 100,
    removeOnFail: 100,
  },
});

// Request validation schema
const runRequestSchema = z.object({
  sessionId: z.string(),
  files: z.array(
    z.object({
      path: z.string(),
      content: z.string(),
    })
  ),
  language: z.string(),
  stdin: z.string().optional(),
  timeoutSec: z.number().min(1).max(60).optional(),
});

// Health check
app.get('/health', (_req: Request, res: Response) => {
  res.json({
    status: 'healthy',
    timestamp: new Date().toISOString(),
    queueSize: runQueue.count(),
    poolStatus: containerPool.getStatus(),
  });
});

// Enqueue job endpoint (called by API server)
app.post('/run', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const validatedData = runRequestSchema.parse(req.body);

    const job = await runQueue.add('execute', {
      ...validatedData,
      createdAt: Date.now(),
    });

    logger.info(`Job enqueued: ${job.id} for session ${validatedData.sessionId}`);

    res.json({
      jobId: job.id,
      status: 'queued',
    });
  } catch (error) {
    next(error);
  }
});

// Get job status
app.get('/run/:jobId', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { jobId } = req.params;
    const job = await runQueue.getJob(jobId);

    if (!job) {
      return res.status(404).json({ error: 'Job not found' });
    }

    const state = await job.getState();
    const result = job.returnvalue;

    res.json({
      jobId,
      status: state,
      result: result || null,
    });
  } catch (error) {
    next(error);
  }
});

// Worker to process jobs
const worker = new Worker(
  'code-execution',
  async (job: Job) => {
    const { sessionId, files, language, stdin, timeoutSec } = job.data;

    logger.info(`Processing job ${job.id} for session ${sessionId}`);

    try {
      const result = await executor.execute({
        files,
        language,
        stdin: stdin || '',
        timeoutMs: (timeoutSec || 30) * 1000,
      });

      logger.info(`Job ${job.id} completed: exit code ${result.exitCode}`);

      // Notify API server via Redis pub/sub
      await redis.publish(
        `session:${sessionId}:run-result`,
        JSON.stringify({
          jobId: job.id,
          ...result,
        })
      );

      return result;
    } catch (error) {
      logger.error(`Job ${job.id} failed:`, error);

      const errorResult = {
        stdout: '',
        stderr: error instanceof Error ? error.message : 'Unknown error',
        exitCode: 1,
        executionTimeMs: 0,
        status: 'error',
      };

      await redis.publish(
        `session:${sessionId}:run-result`,
        JSON.stringify({
          jobId: job.id,
          ...errorResult,
        })
      );

      return errorResult;
    }
  },
  {
    connection: redis,
    concurrency: config.maxConcurrentJobs,
  }
);

worker.on('completed', (job) => {
  logger.info(`Job ${job.id} completed`);
});

worker.on('failed', (job, err) => {
  logger.error(`Job ${job?.id} failed:`, err);
});

// Error handler
app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  logger.error('Request error:', err);

  if (err instanceof z.ZodError) {
    return res.status(400).json({
      error: 'Validation error',
      details: err.errors,
    });
  }

  res.status(500).json({
    error: 'Internal server error',
    message: config.nodeEnv === 'development' ? err.message : undefined,
  });
});

// Start server
async function start() {
  await containerPool.initialize();

  app.listen(config.port, () => {
    logger.info(`Sandbox service running on port ${config.port}`);
    logger.info(`Worker concurrency: ${config.maxConcurrentJobs}`);
  });
}

// Graceful shutdown
process.on('SIGTERM', async () => {
  logger.info('Shutting down...');
  await worker.close();
  await runQueue.close();
  await containerPool.cleanup();
  process.exit(0);
});

start().catch((err) => {
  logger.error('Failed to start sandbox service:', err);
  process.exit(1);
});
