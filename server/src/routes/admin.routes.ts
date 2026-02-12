import { Router, Request, Response, NextFunction } from 'express';
import createError from 'http-errors';
import { User } from '../models/User.js';
import { Session } from '../models/Session.js';
import { Organization } from '../models/Organization.js';
import { RunJob } from '../models/RunJob.js';
import { AuditLog } from '../models/AuditLog.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { getRedisClient } from '../config/redis.js';

const router = Router();

// All admin routes require admin role
router.use(authenticate);
router.use(requireRole('admin'));

// GET /api/v1/admin/stats - System-wide statistics
router.get(
  '/stats',
  async (_req: Request, res: Response, next: NextFunction) => {
    try {
      const [
        totalUsers,
        totalOrganizations,
        totalSessions,
        activeSessions,
        pendingJobs,
      ] = await Promise.all([
        User.countDocuments(),
        Organization.countDocuments(),
        Session.countDocuments(),
        Session.countDocuments({ state: { $in: ['live', 'waiting'] } }),
        RunJob.countDocuments({ status: { $in: ['queued', 'running'] } }),
      ]);

      // Get Redis queue info
      const redis = getRedisClient();
      const queueLength = await redis.llen('sandbox:jobs');

      res.json({
        stats: {
          users: totalUsers,
          organizations: totalOrganizations,
          sessions: {
            total: totalSessions,
            active: activeSessions,
          },
          sandboxQueue: {
            pending: pendingJobs,
            queueLength,
          },
        },
        timestamp: new Date().toISOString(),
      });
    } catch (error) {
      next(error);
    }
  }
);

// GET /api/v1/admin/sessions - List all sessions (admin view)
router.get(
  '/sessions',
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { state, orgId, limit = 50, offset = 0 } = req.query;

      const query: Record<string, unknown> = {};
      if (state) query.state = state;
      if (orgId) query.orgId = orgId;

      const [sessions, total] = await Promise.all([
        Session.find(query)
          .sort({ createdAt: -1 })
          .skip(Number(offset))
          .limit(Number(limit))
          .populate('hostUserId', 'name email')
          .populate('guestUserId', 'name email')
          .populate('orgId', 'name')
          .lean(),
        Session.countDocuments(query),
      ]);

      res.json({
        sessions,
        pagination: { total, limit: Number(limit), offset: Number(offset) },
      });
    } catch (error) {
      next(error);
    }
  }
);

// GET /api/v1/admin/organizations - List all organizations
router.get(
  '/organizations',
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { plan, limit = 50, offset = 0 } = req.query;

      const query: Record<string, unknown> = {};
      if (plan) query.plan = plan;

      const [organizations, total] = await Promise.all([
        Organization.find(query)
          .sort({ createdAt: -1 })
          .skip(Number(offset))
          .limit(Number(limit))
          .lean(),
        Organization.countDocuments(query),
      ]);

      res.json({
        organizations,
        pagination: { total, limit: Number(limit), offset: Number(offset) },
      });
    } catch (error) {
      next(error);
    }
  }
);

// PATCH /api/v1/admin/organizations/:id/plan - Update org plan
router.patch(
  '/organizations/:id/plan',
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { plan, quotas } = req.body;

      const org = await Organization.findById(req.params.id);
      if (!org) {
        throw createError(404, 'Organization not found');
      }

      if (plan) org.plan = plan;
      if (quotas) org.quotas = { ...org.quotas, ...quotas };

      await org.save();

      res.json({ organization: org });
    } catch (error) {
      next(error);
    }
  }
);

// GET /api/v1/admin/audit-logs - View audit logs
router.get(
  '/audit-logs',
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { orgId, actorId, action, limit = 100, offset = 0 } = req.query;

      const query: Record<string, unknown> = {};
      if (orgId) query.orgId = orgId;
      if (actorId) query.actorId = actorId;
      if (action) query.action = action;

      const [logs, total] = await Promise.all([
        AuditLog.find(query)
          .sort({ timestamp: -1 })
          .skip(Number(offset))
          .limit(Number(limit))
          .lean(),
        AuditLog.countDocuments(query),
      ]);

      res.json({
        auditLogs: logs,
        pagination: { total, limit: Number(limit), offset: Number(offset) },
      });
    } catch (error) {
      next(error);
    }
  }
);

// GET /api/v1/admin/sandbox/workers - Sandbox worker status
router.get(
  '/sandbox/workers',
  async (_req: Request, res: Response, next: NextFunction) => {
    try {
      const redis = getRedisClient();

      // Get worker heartbeats from Redis
      const workerKeys = await redis.keys('sandbox:worker:*');
      const workers = [];

      for (const key of workerKeys) {
        const workerData = await redis.hgetall(key);
        workers.push({
          id: key.replace('sandbox:worker:', ''),
          ...workerData,
        });
      }

      const queueLength = await redis.llen('sandbox:jobs');
      const processingCount = await RunJob.countDocuments({ status: 'running' });

      res.json({
        workers,
        queue: {
          pending: queueLength,
          processing: processingCount,
        },
      });
    } catch (error) {
      next(error);
    }
  }
);

// POST /api/v1/admin/sandbox/flush - Flush sandbox queue (emergency)
router.post(
  '/sandbox/flush',
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const redis = getRedisClient();

      // Move all queued jobs to failed
      const queueLength = await redis.llen('sandbox:jobs');
      await redis.del('sandbox:jobs');

      // Update pending RunJob records
      await RunJob.updateMany(
        { status: 'queued' },
        { status: 'failed', stderr: 'Queue flushed by admin' }
      );

      // Log audit
      await AuditLog.create({
        actorId: req.user!._id,
        actorEmail: req.user!.email,
        action: 'org.settings_updated',
        target: { type: 'sandbox', name: 'queue' },
        metadata: { action: 'flush', jobsCleared: queueLength },
      });

      res.json({
        message: 'Queue flushed',
        jobsCleared: queueLength,
      });
    } catch (error) {
      next(error);
    }
  }
);

export default router;
