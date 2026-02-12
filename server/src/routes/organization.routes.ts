import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import createError from 'http-errors';
import { Organization } from '../models/Organization.js';
import { User } from '../models/User.js';
import { authenticate, requireRole, requireOrgMember } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';

const router = Router();

// Validation schemas
const createOrgSchema = z.object({
  body: z.object({
    name: z.string().min(1).max(100),
    slug: z
      .string()
      .min(3)
      .max(50)
      .regex(/^[a-z0-9-]+$/),
  }),
});

const updateOrgSchema = z.object({
  body: z.object({
    name: z.string().min(1).max(100).optional(),
    branding: z
      .object({
        logoUrl: z.string().url().optional(),
        primaryColor: z.string().optional(),
        emailFooter: z.string().max(500).optional(),
      })
      .optional(),
    retentionDays: z.number().min(7).max(365).optional(),
  }),
});

// GET /api/v1/organizations/:id - Get organization details
router.get(
  '/:id',
  authenticate,
  requireOrgMember,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const org = await Organization.findById(req.params.id);

      if (!org) {
        throw createError(404, 'Organization not found');
      }

      res.json({ organization: org });
    } catch (error) {
      next(error);
    }
  }
);

// POST /api/v1/organizations - Create organization
router.post(
  '/',
  authenticate,
  validate(createOrgSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { name, slug } = req.body;

      // Check if slug is available
      const existing = await Organization.findOne({ slug });
      if (existing) {
        throw createError(409, 'Organization slug already taken');
      }

      const org = await Organization.create({
        name,
        slug,
        admins: [req.user!._id],
      });

      // Update user to be org admin
      await User.findByIdAndUpdate(req.user!._id, {
        orgId: org._id,
        role: 'org_admin',
      });

      res.status(201).json({ organization: org });
    } catch (error) {
      next(error);
    }
  }
);

// PATCH /api/v1/organizations/:id - Update organization
router.patch(
  '/:id',
  authenticate,
  requireRole('org_admin'),
  requireOrgMember,
  validate(updateOrgSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const org = await Organization.findByIdAndUpdate(
        req.params.id,
        { $set: req.body },
        { new: true }
      );

      if (!org) {
        throw createError(404, 'Organization not found');
      }

      res.json({ organization: org });
    } catch (error) {
      next(error);
    }
  }
);

// POST /api/v1/organizations/:id/members - Add member
router.post(
  '/:id/members',
  authenticate,
  requireRole('org_admin'),
  requireOrgMember,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { email, role } = req.body;

      const user = await User.findOne({ email });

      if (!user) {
        throw createError(404, 'User not found');
      }

      if (user.orgId) {
        throw createError(400, 'User already belongs to an organization');
      }

      const validRoles = ['candidate', 'interviewer', 'hiring_manager'];
      if (!validRoles.includes(role)) {
        throw createError(400, 'Invalid role');
      }

      user.orgId = req.user!.orgId;
      user.role = role;
      await user.save();

      res.json({ user: { id: user._id, email: user.email, role: user.role } });
    } catch (error) {
      next(error);
    }
  }
);

// DELETE /api/v1/organizations/:id/members/:userId - Remove member
router.delete(
  '/:id/members/:userId',
  authenticate,
  requireRole('org_admin'),
  requireOrgMember,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const user = await User.findById(req.params.userId);

      if (!user) {
        throw createError(404, 'User not found');
      }

      if (user.orgId?.toString() !== req.params.id) {
        throw createError(400, 'User is not a member of this organization');
      }

      // Cannot remove self
      if (user._id.toString() === req.user!._id.toString()) {
        throw createError(400, 'Cannot remove yourself');
      }

      user.orgId = undefined;
      user.role = 'candidate';
      await user.save();

      res.status(204).send();
    } catch (error) {
      next(error);
    }
  }
);

// GET /api/v1/organizations/:id/usage - Get usage stats
router.get(
  '/:id/usage',
  authenticate,
  requireRole('org_admin', 'hiring_manager'),
  requireOrgMember,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const org = await Organization.findById(req.params.id).select(
        'quotas usage plan'
      );

      if (!org) {
        throw createError(404, 'Organization not found');
      }

      res.json({
        plan: org.plan,
        quotas: org.quotas,
        usage: org.usage,
      });
    } catch (error) {
      next(error);
    }
  }
);

export default router;
