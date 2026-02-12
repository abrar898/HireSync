import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import createError from 'http-errors';
import { User } from '../models/User.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';

const router = Router();

// Validation schemas
const updateProfileSchema = z.object({
  body: z.object({
    name: z.string().min(1).max(100).optional(),
    bio: z.string().max(500).optional(),
    timezone: z.string().optional(),
    skills: z.array(z.string()).optional(),
    publicPortfolio: z.string().url().optional().or(z.literal('')),
    notificationPrefs: z
      .object({
        email: z.boolean().optional(),
        push: z.boolean().optional(),
        sms: z.boolean().optional(),
      })
      .optional(),
  }),
});

// GET /api/v1/users/me - Get current user profile
router.get(
  '/me',
  authenticate,
  async (req: Request, res: Response) => {
    res.json({ user: req.user });
  }
);

// GET /api/v1/users/profile - Get current user profile (alias)
router.get(
  '/profile',
  authenticate,
  async (req: Request, res: Response) => {
    res.json({ user: req.user });
  }
);

// PATCH /api/v1/users/me - Update current user profile
router.patch(
  '/me',
  authenticate,
  validate(updateProfileSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const updates = req.body;

      const user = await User.findByIdAndUpdate(
        req.user!._id,
        { $set: updates },
        { new: true, runValidators: true }
      );

      res.json({ user });
    } catch (error) {
      next(error);
    }
  }
);

// PATCH /api/v1/users/profile - Update current user profile (alias)
router.patch(
  '/profile',
  authenticate,
  validate(updateProfileSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const updates = req.body;

      const user = await User.findByIdAndUpdate(
        req.user!._id,
        { $set: updates },
        { new: true, runValidators: true }
      );

      res.json({ user });
    } catch (error) {
      next(error);
    }
  }
);

// GET /api/v1/users/:id - Get user by ID (admin or same org)
router.get(
  '/:id',
  authenticate,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const user = await User.findById(req.params.id).select(
        'name email avatarUrl bio skills role'
      );

      if (!user) {
        throw createError(404, 'User not found');
      }

      // Only allow viewing users in same org or if admin
      if (
        req.user!.role !== 'admin' &&
        user.orgId?.toString() !== req.user!.orgId?.toString()
      ) {
        throw createError(403, 'Access denied');
      }

      res.json({ user });
    } catch (error) {
      next(error);
    }
  }
);

// GET /api/v1/users - List users (admin or org admin)
router.get(
  '/',
  authenticate,
  requireRole('org_admin'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { role, limit = 50, offset = 0, search } = req.query;

      const query: Record<string, unknown> = {};

      // Org admins can only see their org users
      if (req.user!.role !== 'admin') {
        query.orgId = req.user!.orgId;
      }

      if (role) {
        query.role = role;
      }

      if (search) {
        query.$or = [
          { name: { $regex: search, $options: 'i' } },
          { email: { $regex: search, $options: 'i' } },
        ];
      }

      const [users, total] = await Promise.all([
        User.find(query)
          .select('name email role avatarUrl createdAt lastSeen')
          .sort({ createdAt: -1 })
          .skip(Number(offset))
          .limit(Number(limit))
          .lean(),
        User.countDocuments(query),
      ]);

      res.json({
        users,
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

// PATCH /api/v1/users/:id/role - Update user role (admin only)
router.patch(
  '/:id/role',
  authenticate,
  requireRole('org_admin'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { role } = req.body;

      const validRoles = ['candidate', 'interviewer', 'hiring_manager', 'org_admin'];
      if (!validRoles.includes(role)) {
        throw createError(400, 'Invalid role');
      }

      // Org admins cannot promote to admin
      if (role === 'admin' && req.user!.role !== 'admin') {
        throw createError(403, 'Cannot promote to admin');
      }

      const user = await User.findById(req.params.id);

      if (!user) {
        throw createError(404, 'User not found');
      }

      // Org admins can only modify users in their org
      if (
        req.user!.role !== 'admin' &&
        user.orgId?.toString() !== req.user!.orgId?.toString()
      ) {
        throw createError(403, 'Cannot modify users outside your organization');
      }

      user.role = role;
      await user.save();

      res.json({ user });
    } catch (error) {
      next(error);
    }
  }
);

export default router;
