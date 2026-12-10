import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import createError from 'http-errors';
import { Question } from '../models/Question.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';

const router = Router();

// Validation schemas
const createQuestionSchema = z.object({
  body: z.object({
    title: z.string().min(1).max(200),
    description: z.string().min(1).max(10000),
    starterCode: z.record(z.string()).optional(),
    canonicalSolution: z.record(z.string()).optional(),
    tests: z
      .array(
        z.object({
          stdin: z.string().optional(),
          expectedStdout: z.string(),
          hidden: z.boolean().optional(),
          weight: z.number().optional(),
        })
      )
      .optional(),
    difficulty: z.enum(['easy', 'medium', 'hard']).optional(),
    tags: z.array(z.string()).optional(),
    category: z.string().optional(),
    timeEstimateMinutes: z.number().min(5).max(180).optional(),
    isPublic: z.boolean().optional(),
  }),
});

// GET /api/v1/questions - List questions
router.get(
  '/',
  authenticate,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const {
        difficulty,
        category,
        tags,
        search,
        isPublic,
        limit = 20,
        offset = 0,
      } = req.query;

      // Only match on orgId when the user has one: `{ orgId: undefined }` would match everything.
      const visibility: Record<string, unknown>[] = [{ isPublic: true }, { createdBy: req.user!._id }];
      if (req.user!.orgId) visibility.push({ orgId: req.user!.orgId });
      const query: Record<string, unknown> = { $or: visibility };

      if (difficulty) {
        query.difficulty = difficulty;
      }

      if (category) {
        query.category = category;
      }

      if (tags) {
        const tagList = (tags as string).split(',');
        query.tags = { $in: tagList };
      }

      if (isPublic === 'true') {
        query.isPublic = true;
      }

      if (search) {
        query.$text = { $search: search as string };
      }

      const [questions, total] = await Promise.all([
        Question.find(query)
          .select('title difficulty tags category timeEstimateMinutes createdAt')
          .sort({ createdAt: -1 })
          .skip(Number(offset))
          .limit(Number(limit))
          .lean(),
        Question.countDocuments(query),
      ]);

      res.json({
        questions,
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

// GET /api/v1/questions/:id - Get question details
router.get(
  '/:id',
  authenticate,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const question = await Question.findById(req.params.id).populate(
        'createdBy',
        'name'
      );

      if (!question) {
        throw createError(404, 'Question not found');
      }

      // Check access
      const canAccess =
        question.isPublic ||
        question.createdBy._id.toString() === req.user!._id.toString() ||
        question.orgId?.toString() === req.user!.orgId?.toString() ||
        req.user!.role === 'admin';

      if (!canAccess) {
        throw createError(403, 'Access denied');
      }

      // Hide canonical solution from candidates
      if (req.user!.role === 'candidate') {
        question.canonicalSolution = undefined;
        // Hide hidden test cases
        question.tests = question.tests.filter((t) => !t.hidden);
      }

      res.json({ question });
    } catch (error) {
      next(error);
    }
  }
);

// POST /api/v1/questions - Create question
router.post(
  '/',
  authenticate,
  requireRole('interviewer', 'hiring_manager', 'org_admin'),
  validate(createQuestionSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const question = await Question.create({
        ...req.body,
        createdBy: req.user!._id,
        orgId: req.user!.orgId,
      });

      res.status(201).json({ question });
    } catch (error) {
      next(error);
    }
  }
);

// PATCH /api/v1/questions/:id - Update question
router.patch(
  '/:id',
  authenticate,
  requireRole('interviewer', 'hiring_manager', 'org_admin'),
  validate(createQuestionSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const question = await Question.findById(req.params.id);

      if (!question) {
        throw createError(404, 'Question not found');
      }

      // Only creator, org admin, or system admin can edit
      const canEdit =
        question.createdBy.toString() === req.user!._id.toString() ||
        (question.orgId?.toString() === req.user!.orgId?.toString() &&
          ['org_admin', 'hiring_manager'].includes(req.user!.role)) ||
        req.user!.role === 'admin';

      if (!canEdit) {
        throw createError(403, 'Cannot edit this question');
      }

      // Increment version on update
      const updates = {
        ...req.body,
        version: question.version + 1,
      };

      const updated = await Question.findByIdAndUpdate(
        req.params.id,
        { $set: updates },
        { new: true }
      );

      res.json({ question: updated });
    } catch (error) {
      next(error);
    }
  }
);

// DELETE /api/v1/questions/:id - Delete question
router.delete(
  '/:id',
  authenticate,
  requireRole('interviewer', 'hiring_manager', 'org_admin'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const question = await Question.findById(req.params.id);

      if (!question) {
        throw createError(404, 'Question not found');
      }

      const canDelete =
        question.createdBy.toString() === req.user!._id.toString() ||
        req.user!.role === 'admin' ||
        (req.user!.role === 'org_admin' &&
          question.orgId?.toString() === req.user!.orgId?.toString());

      if (!canDelete) {
        throw createError(403, 'Cannot delete this question');
      }

      await question.deleteOne();

      res.status(204).send();
    } catch (error) {
      next(error);
    }
  }
);

export default router;
