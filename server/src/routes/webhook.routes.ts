import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import crypto from 'crypto';
import createError from 'http-errors';
import mongoose from 'mongoose';
import { authenticate, requireRole, requireOrgMember } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { logger } from '../utils/logger.js';

const router = Router();

// Webhook model (inline for simplicity - could be separate file)
interface IWebhook {
  _id: mongoose.Types.ObjectId;
  orgId: mongoose.Types.ObjectId;
  url: string;
  events: string[];
  secret: string;
  active: boolean;
  createdBy: mongoose.Types.ObjectId;
  createdAt: Date;
  lastTriggered?: Date;
  failureCount: number;
}

const webhookSchema = new mongoose.Schema<IWebhook>({
  orgId: { type: mongoose.Schema.Types.ObjectId, ref: 'Organization', required: true },
  url: { type: String, required: true },
  events: [{ type: String, required: true }],
  secret: { type: String, required: true },
  active: { type: Boolean, default: true },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  createdAt: { type: Date, default: Date.now },
  lastTriggered: Date,
  failureCount: { type: Number, default: 0 },
});

const Webhook = mongoose.model<IWebhook>('Webhook', webhookSchema);

// Validation schemas
const createWebhookSchema = z.object({
  body: z.object({
    url: z.string().url(),
    events: z.array(
      z.enum([
        'session.created',
        'session.started',
        'session.completed',
        'run.completed',
        'recording.available',
        'score.created',
      ])
    ).min(1),
  }),
});

// Supported webhook events
export const WEBHOOK_EVENTS = [
  'session.created',
  'session.started',
  'session.completed',
  'run.completed',
  'recording.available',
  'score.created',
] as const;

// GET /api/v1/webhooks - List webhooks for org
router.get(
  '/',
  authenticate,
  requireRole('org_admin', 'hiring_manager'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!req.user!.orgId) {
        throw createError(400, 'User must belong to an organization');
      }

      const webhooks = await Webhook.find({ orgId: req.user!.orgId })
        .select('-secret')
        .populate('createdBy', 'name email')
        .lean();

      res.json({ webhooks });
    } catch (error) {
      next(error);
    }
  }
);

// POST /api/v1/webhooks/register - Register a webhook
router.post(
  '/register',
  authenticate,
  requireRole('org_admin'),
  validate(createWebhookSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!req.user!.orgId) {
        throw createError(400, 'User must belong to an organization');
      }

      const { url, events } = req.body;

      // Generate webhook secret
      const secret = crypto.randomBytes(32).toString('hex');

      const webhook = await Webhook.create({
        orgId: req.user!.orgId,
        url,
        events,
        secret,
        createdBy: req.user!._id,
      });

      logger.info(`Webhook registered: ${webhook._id} for org ${req.user!.orgId}`);

      res.status(201).json({
        webhookId: webhook._id,
        secret, // Only returned once at creation
        status: 'active',
      });
    } catch (error) {
      next(error);
    }
  }
);

// PATCH /api/v1/webhooks/:id - Update webhook
router.patch(
  '/:id',
  authenticate,
  requireRole('org_admin'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { events, active } = req.body;

      const webhook = await Webhook.findOne({
        _id: req.params.id,
        orgId: req.user!.orgId,
      });

      if (!webhook) {
        throw createError(404, 'Webhook not found');
      }

      if (events) webhook.events = events;
      if (typeof active === 'boolean') webhook.active = active;

      await webhook.save();

      res.json({ webhook: { ...webhook.toObject(), secret: undefined } });
    } catch (error) {
      next(error);
    }
  }
);

// DELETE /api/v1/webhooks/:id - Delete webhook
router.delete(
  '/:id',
  authenticate,
  requireRole('org_admin'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await Webhook.deleteOne({
        _id: req.params.id,
        orgId: req.user!.orgId,
      });

      if (result.deletedCount === 0) {
        throw createError(404, 'Webhook not found');
      }

      logger.info(`Webhook deleted: ${req.params.id}`);

      res.status(204).send();
    } catch (error) {
      next(error);
    }
  }
);

// POST /api/v1/webhooks/:id/test - Test webhook
router.post(
  '/:id/test',
  authenticate,
  requireRole('org_admin'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const webhook = await Webhook.findOne({
        _id: req.params.id,
        orgId: req.user!.orgId,
      });

      if (!webhook) {
        throw createError(404, 'Webhook not found');
      }

      // Send test payload
      const testPayload = {
        event: 'webhook.test',
        timestamp: new Date().toISOString(),
        payload: {
          message: 'This is a test webhook delivery',
          webhookId: webhook._id,
        },
      };

      const signature = crypto
        .createHmac('sha256', webhook.secret)
        .update(JSON.stringify(testPayload))
        .digest('hex');

      try {
        const response = await fetch(webhook.url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-HireSync-Signature': signature,
            'X-HireSync-Event': 'webhook.test',
          },
          body: JSON.stringify(testPayload),
        });

        res.json({
          success: response.ok,
          statusCode: response.status,
          message: response.ok ? 'Webhook test successful' : 'Webhook returned error',
        });
      } catch (fetchError) {
        res.json({
          success: false,
          message: 'Failed to reach webhook URL',
          error: (fetchError as Error).message,
        });
      }
    } catch (error) {
      next(error);
    }
  }
);

// Utility function to trigger webhooks (used by other services)
export async function triggerWebhook(
  orgId: string,
  event: string,
  payload: Record<string, unknown>
): Promise<void> {
  const webhooks = await Webhook.find({
    orgId,
    events: event,
    active: true,
    failureCount: { $lt: 10 }, // Skip webhooks with too many failures
  });

  for (const webhook of webhooks) {
    const body = {
      event,
      timestamp: new Date().toISOString(),
      payload,
    };

    const signature = crypto
      .createHmac('sha256', webhook.secret)
      .update(JSON.stringify(body))
      .digest('hex');

    try {
      const response = await fetch(webhook.url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-HireSync-Signature': signature,
          'X-HireSync-Event': event,
        },
        body: JSON.stringify(body),
      });

      if (response.ok) {
        webhook.lastTriggered = new Date();
        webhook.failureCount = 0;
      } else {
        webhook.failureCount += 1;
      }
      await webhook.save();
    } catch (error) {
      logger.error(`Webhook delivery failed: ${webhook._id}`, error);
      webhook.failureCount += 1;
      await webhook.save();
    }
  }
}

export default router;
