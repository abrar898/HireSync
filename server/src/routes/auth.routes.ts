import { Router, Request, Response, NextFunction } from 'express';
import passport from 'passport';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import createError from 'http-errors';
import { User, IUser } from '../models/User.js';
import { config } from '../config/index.js';
import { validate } from '../middleware/validate.js';
import { authenticate } from '../middleware/auth.js';
import { logger } from '../utils/logger.js';

const router = Router();

// Validation schemas
const registerSchema = z.object({
  body: z.object({
    email: z.string().email(),
    password: z.string().min(8).max(128),
    name: z.string().min(1).max(100),
    role: z.enum(['candidate', 'interviewer']).optional(),
  }),
});

const loginSchema = z.object({
  body: z.object({
    email: z.string().email(),
    password: z.string(),
  }),
});

const refreshSchema = z.object({
  body: z.object({
    refreshToken: z.string(),
  }),
});

// Generate tokens
function generateTokens(user: IUser): { accessToken: string; refreshToken: string } {
  const payload = {
    sub: user._id.toString(),
    email: user.email,
    role: user.role,
    orgId: user.orgId?.toString(),
  };

  const accessToken = jwt.sign(payload, config.jwtSecret, {
    expiresIn: config.jwtAccessExpiry as jwt.SignOptions['expiresIn'],
  });

  const refreshToken = jwt.sign(payload, config.jwtRefreshSecret, {
    expiresIn: config.jwtRefreshExpiry as jwt.SignOptions['expiresIn'],
  });

  return { accessToken, refreshToken };
}

// Tokens go in the URL fragment so they never reach server logs or Referer headers.
function oauthRedirect(tokens: { accessToken: string; refreshToken: string }): string {
  const params = new URLSearchParams(tokens);
  return `${config.clientUrl}/auth/callback#${params.toString()}`;
}

// POST /api/v1/auth/register
router.post(
  '/register',
  validate(registerSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { email, password, name, role } = req.body;

      const existingUser = await User.findOne({ email });
      if (existingUser) {
        throw createError(409, 'Email already registered');
      }

      const user = await User.create({
        email,
        password,
        name,
        role: role || 'candidate',
      });

      const tokens = generateTokens(user);

      logger.info(`User registered: ${email}`);

      res.status(201).json({
        user: {
          id: user._id,
          email: user.email,
          name: user.name,
          role: user.role,
        },
        ...tokens,
      });
    } catch (error) {
      next(error);
    }
  }
);

// POST /api/v1/auth/login
router.post(
  '/login',
  validate(loginSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { email, password } = req.body;

      const user = await User.findOne({ email }).select('+password');
      if (!user) {
        throw createError(401, 'Invalid credentials');
      }

      const isValid = await user.comparePassword(password);
      if (!isValid) {
        throw createError(401, 'Invalid credentials');
      }

      user.lastSeen = new Date();
      await user.save();

      const tokens = generateTokens(user);

      logger.info(`User logged in: ${email}`);

      res.json({
        user: {
          id: user._id,
          email: user.email,
          name: user.name,
          role: user.role,
          orgId: user.orgId,
        },
        ...tokens,
      });
    } catch (error) {
      next(error);
    }
  }
);

// POST /api/v1/auth/refresh
router.post(
  '/refresh',
  validate(refreshSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { refreshToken } = req.body;

      const decoded = jwt.verify(refreshToken, config.jwtRefreshSecret) as {
        sub: string;
      };

      const user = await User.findById(decoded.sub);
      if (!user) {
        throw createError(401, 'User not found');
      }

      const tokens = generateTokens(user);

      res.json(tokens);
    } catch (error) {
      if (error instanceof jwt.TokenExpiredError) {
        return next(createError(401, 'Refresh token expired'));
      }
      if (error instanceof jwt.JsonWebTokenError) {
        return next(createError(401, 'Invalid refresh token'));
      }
      next(error);
    }
  }
);

// GET /api/v1/auth/me
router.get(
  '/me',
  authenticate,
  async (req: Request, res: Response) => {
    res.json({ user: req.user });
  }
);

// POST /api/v1/auth/logout
router.post('/logout', authenticate, (_req: Request, res: Response) => {
  // In a more complete implementation, you would invalidate the refresh token
  res.json({ message: 'Logged out successfully' });
});

// Google OAuth routes
router.get(
  '/google',
  passport.authenticate('google', { scope: ['profile', 'email'] })
);

router.get(
  '/google/callback',
  passport.authenticate('google', { session: false, failureRedirect: '/login' }),
  (req: Request, res: Response) => {
    const tokens = generateTokens(req.user as IUser);
    // Redirect to frontend with tokens
    res.redirect(
      oauthRedirect(tokens)
    );
  }
);

// GitHub OAuth routes
router.get(
  '/github',
  passport.authenticate('github', { scope: ['user:email'] })
);

router.get(
  '/github/callback',
  passport.authenticate('github', { session: false, failureRedirect: '/login' }),
  (req: Request, res: Response) => {
    const tokens = generateTokens(req.user as IUser);
    res.redirect(
      oauthRedirect(tokens)
    );
  }
);

export default router;
