import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import createError from 'http-errors';
import { Session } from '../models/Session.js';
import { RunJob } from '../models/RunJob.js';
import { Question } from '../models/Question.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { getRedisClient, usingRedis } from '../config/redis.js';
import { logger } from '../utils/logger.js';
import { config } from '../config/index.js';

const router = Router();

// Validation schemas
const createSessionSchema = z.object({
  body: z.object({
    title: z.string().min(1).max(200).optional(),
    language: z.enum(['javascript', 'typescript', 'python', 'java', 'cpp', 'c', 'go', 'rust', 'ruby', 'php']),
    durationMin: z.number().min(15).max(180).optional(),
    durationMinutes: z.number().min(15).max(180).optional(), // alias
    difficulty: z.enum(['easy', 'medium', 'hard']).optional(),
    templateId: z.string().optional(),
    questionId: z.string().optional(),
    scheduledAt: z.string().optional(),
    tags: z.array(z.string()).optional(),
  }),
});

const runCodeSchema = z.object({
  body: z.object({
    fileSnapshot: z.array(
      z.object({
        path: z.string(),
        content: z.string(),
      })
    ),
    stdin: z.string().optional(),
    timeoutSec: z.number().min(1).max(30).optional(),
  }),
});

// GET /api/v1/sessions - List user's sessions
router.get(
  '/',
  authenticate,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { state, limit = 20, offset = 0 } = req.query;

      const query: Record<string, unknown> = {
        $or: [
          { hostUserId: req.user!._id },
          { guestUserId: req.user!._id },
        ],
      };

      if (state) {
        query.state = state;
      }

      const [sessions, total] = await Promise.all([
        Session.find(query)
          .sort({ createdAt: -1 })
          .skip(Number(offset))
          .limit(Number(limit))
          .populate('hostUserId', 'name email avatarUrl')
          .populate('guestUserId', 'name email avatarUrl')
          .lean(),
        Session.countDocuments(query),
      ]);

      res.json({
        sessions,
        pagination: {
          total,
          limit: Number(limit),
          offset: Number(offset),
        },
      });
    } catch (error) {
      next(error);
    }
  }
);

// POST /api/v1/sessions - Create a new session
router.post(
  '/',
  authenticate,
  requireRole('interviewer', 'hiring_manager', 'org_admin'),
  validate(createSessionSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const {
        title,
        language,
        durationMin,
        durationMinutes,
        difficulty,
        templateId,
        questionId,
        scheduledAt,
        tags,
      } = req.body;

      const duration = durationMin || durationMinutes || 45;
      const question = questionId ? await Question.findById(questionId).catch(() => null) : null;
      if (questionId && !question) {
        throw createError(400, 'Question not found');
      }
      const sessionTitle =
        title || (question ? question.title : `${language.charAt(0).toUpperCase() + language.slice(1)} Interview`);
      const starterMap = question?.starterCode as unknown as Map<string, string> | undefined;
      const starter = starterMap?.get(language) || getStarterCode(language);

      const session = await Session.create({
        hostUserId: req.user!._id,
        orgId: req.user!.orgId,
        title: sessionTitle,
        language,
        durationMinutes: duration,
        difficulty: difficulty || question?.difficulty || 'medium',
        templateId,
        questionId,
        scheduledAt: scheduledAt ? new Date(scheduledAt) : undefined,
        tags: tags || [],
        files: [
          {
            path: `main.${getExtension(language)}`,
            content: starter,
            language,
          },
        ],
      });

      const inviteLink = `${config.clientUrl}/join/${session.inviteToken}`;

      logger.info(`Session created: ${session._id} by ${req.user!.email}`);

      res.status(201).json({
        id: session._id,
        session_id: session._id,
        session,
        invite_link: inviteLink,
        inviteToken: session.inviteToken,
      });
    } catch (error) {
      next(error);
    }
  }
);

// GET /api/v1/sessions/:id - Get session details
router.get(
  '/:id',
  authenticate,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const session = await Session.findById(req.params.id)
        .populate('hostUserId', 'name email avatarUrl')
        .populate('guestUserId', 'name email avatarUrl')
        .populate('questionId', 'title description difficulty tags tests starterCode timeEstimateMinutes');

      if (!session) {
        throw createError(404, 'Session not found');
      }

      // Check if user has access
      const userId = req.user!._id.toString();
      const isHost = session.hostUserId._id.toString() === userId;
      const isGuest = session.guestUserId?._id.toString() === userId;
      const isAdmin = req.user!.role === 'admin';

      if (!isHost && !isGuest && !isAdmin) {
        throw createError(403, 'Access denied');
      }

      // Candidates never see hidden test cases.
      const json = session.toObject({ flattenMaps: true }) as unknown as Record<string, unknown>;
      const question = json.questionId as { tests?: Array<{ hidden?: boolean }> } | null;
      if (!isHost && !isAdmin && question?.tests) {
        question.tests = question.tests.filter((t) => !t.hidden);
      }

      res.json({ session: json });
    } catch (error) {
      next(error);
    }
  }
);

// POST /api/v1/sessions/join/:token - Join session via invite token (primary endpoint)
router.post(
  '/join/:token',
  authenticate,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { token } = req.params;

      const session = await Session.findOne({ inviteToken: token })
        .populate('hostUserId', 'name email avatarUrl')
        .populate('questionId', 'title difficulty');

      if (!session) {
        throw createError(404, 'Invalid invite token');
      }

      if (session.inviteExpiresAt < new Date()) {
        throw createError(410, 'Invite link has expired');
      }

      if (!['scheduled', 'waiting', 'live'].includes(session.state)) {
        throw createError(400, 'Session is not available for joining');
      }

      // Don't allow host to join as guest
      if (session.hostUserId._id.toString() === req.user!._id.toString()) {
        return res.json({
          sessionId: session._id,
          session,
          role: 'host'
        });
      }

      // Each interview has one candidate seat: the first person to accept the invite.
      if (!session.guestUserId) {
        session.guestUserId = req.user!._id;
      } else if (session.guestUserId.toString() !== req.user!._id.toString()) {
        throw createError(409, 'This interview already has a candidate');
      }

      // Update state to waiting if scheduled
      if (session.state === 'scheduled') {
        session.state = 'waiting';
      }

      await session.save();

      logger.info(`User ${req.user!.email} joined session ${session._id}`);

      res.json({
        sessionId: session._id,
        session,
        role: 'guest'
      });
    } catch (error) {
      next(error);
    }
  }
);

// POST /api/v1/sessions/:id/join - Join session via invite token (legacy)
router.post(
  '/:id/join',
  authenticate,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { token } = req.body;

      const session = await Session.findOne({
        _id: req.params.id,
        inviteToken: token,
      });

      if (!session) {
        throw createError(404, 'Invalid session or invite token');
      }

      if (session.inviteExpiresAt < new Date()) {
        throw createError(410, 'Invite link has expired');
      }

      if (!['scheduled', 'waiting', 'live'].includes(session.state)) {
        throw createError(400, 'Session is not available for joining');
      }

      // Each interview has one candidate seat: the first person to accept the invite.
      if (!session.guestUserId) {
        session.guestUserId = req.user!._id;
      } else if (session.guestUserId.toString() !== req.user!._id.toString()) {
        throw createError(409, 'This interview already has a candidate');
      }

      // Update state to waiting if scheduled
      if (session.state === 'scheduled') {
        session.state = 'waiting';
      }

      await session.save();

      logger.info(`User ${req.user!.email} joined session ${session._id}`);

      res.json({ session });
    } catch (error) {
      next(error);
    }
  }
);

// PATCH /api/v1/sessions/:id/state - Update session state
router.patch(
  '/:id/state',
  authenticate,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { state } = req.body;

      const session = await Session.findById(req.params.id);

      if (!session) {
        throw createError(404, 'Session not found');
      }

      // Only host can change state
      if (session.hostUserId.toString() !== req.user!._id.toString()) {
        throw createError(403, 'Only host can change session state');
      }

      // Validate state transitions
      const validTransitions: Record<string, string[]> = {
        scheduled: ['waiting', 'cancelled'],
        waiting: ['live', 'cancelled'],
        live: ['paused', 'completed'],
        paused: ['live', 'completed'],
      };

      if (!validTransitions[session.state]?.includes(state)) {
        throw createError(
          400,
          `Cannot transition from ${session.state} to ${state}`
        );
      }

      session.state = state;

      if (state === 'live' && !session.startedAt) {
        session.startedAt = new Date();
      }

      if (state === 'completed' || state === 'cancelled') {
        session.endedAt = new Date();
      }

      await session.save();

      // Notify connected clients via Redis pub/sub
      const redis = getRedisClient();
      await redis.publish(
        `session:${session._id}:state`,
        JSON.stringify({ state: session.state })
      );

      res.json({ session });
    } catch (error) {
      next(error);
    }
  }
);

// POST /api/v1/sessions/:id/run - Execute code
router.post(
  '/:id/run',
  authenticate,
  validate(runCodeSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const session = await Session.findById(req.params.id);

      if (!session) {
        throw createError(404, 'Session not found');
      }

      if (!['live', 'waiting'].includes(session.state)) {
        throw createError(400, 'Session is not active');
      }

      // Server-side execution needs the Docker sandbox worker, which reads jobs from Redis.
      // Without it the client runs JavaScript, TypeScript and Python in a browser worker.
      if (!config.sandboxServiceUrl || !usingRedis()) {
        throw createError(501, 'Server-side execution is not enabled on this deployment');
      }

      const isParticipant = [session.hostUserId, session.guestUserId]
        .some((id) => id?.toString() === req.user!._id.toString());
      if (!isParticipant) {
        throw createError(403, 'Access denied');
      }

      const { fileSnapshot, stdin = '', timeoutSec = 10 } = req.body;

      // Create a run job
      const runJob = await RunJob.create({
        sessionId: session._id,
        userId: req.user!._id,
        fileSnapshot,
        language: session.language,
        stdin,
        status: 'queued',
      });

      // Enqueue job in Redis for sandbox worker
      const redis = getRedisClient();
      await redis.lpush(
        'sandbox:jobs',
        JSON.stringify({
          jobId: runJob._id.toString(),
          sessionId: session._id.toString(),
          fileSnapshot,
          language: session.language,
          stdin,
          timeoutMs: timeoutSec * 1000,
        })
      );

      logger.info(
        `Code run queued: job ${runJob._id} for session ${session._id}`
      );

      res.status(202).json({
        jobId: runJob._id,
        status: 'queued',
      });
    } catch (error) {
      next(error);
    }
  }
);

// GET /api/v1/sessions/:id/runs/:jobId - Get run result
router.get(
  '/:id/runs/:jobId',
  authenticate,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const runJob = await RunJob.findOne({
        _id: req.params.jobId,
        sessionId: req.params.id,
      });

      if (!runJob) {
        throw createError(404, 'Run job not found');
      }

      res.json({ runJob });
    } catch (error) {
      next(error);
    }
  }
);

// GET /api/v1/sessions/:id/replay - Get replay data
router.get(
  '/:id/replay',
  authenticate,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const session = await Session.findById(req.params.id);

      if (!session) {
        throw createError(404, 'Session not found');
      }

      if (session.state !== 'completed') {
        throw createError(400, 'Session replay not available yet');
      }

      res.json({
        recordingUrl: session.recordingUrl,
        transcriptUrl: session.transcriptUrl,
        // Timeline would be fetched from a separate store
      });
    } catch (error) {
      next(error);
    }
  }
);

// Helper functions
function getExtension(language: string): string {
  const extensions: Record<string, string> = {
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
  return extensions[language] || 'txt';
}

function getStarterCode(language: string): string {
  const starters: Record<string, string> = {
    javascript: '// Write your solution here\n\nfunction solution() {\n  \n}\n\n// Example usage:\nconsole.log(solution());\n',
    typescript: '// Write your solution here\n\nfunction solution(): void {\n  \n}\n\n// Example usage:\nconsole.log(solution());\n',
    python: '# Write your solution here\n\ndef solution():\n    pass\n\n# Example usage:\nprint(solution())\n',
    java: 'public class Main {\n    public static void main(String[] args) {\n        // Write your solution here\n        System.out.println("Hello, World!");\n    }\n}\n',
    cpp: '#include <iostream>\nusing namespace std;\n\nint main() {\n    // Write your solution here\n    cout << "Hello, World!" << endl;\n    return 0;\n}\n',
    c: '#include <stdio.h>\n\nint main() {\n    // Write your solution here\n    printf("Hello, World!\\n");\n    return 0;\n}\n',
    go: 'package main\n\nimport "fmt"\n\nfunc main() {\n    // Write your solution here\n    fmt.Println("Hello, World!")\n}\n',
    rust: 'fn main() {\n    // Write your solution here\n    println!("Hello, World!");\n}\n',
    ruby: '# Write your solution here\n\ndef solution\n  # your code here\nend\n\n# Example usage:\nputs solution\n',
    php: '<?php\n// Write your solution here\n\nfunction solution() {\n    // your code here\n}\n\n// Example usage:\necho solution();\n',
  };
  return starters[language] || '// Write your solution here\n';
}

export default router;
