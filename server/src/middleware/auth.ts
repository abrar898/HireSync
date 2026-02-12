import { Request, Response, NextFunction } from 'express';
import passport from 'passport';
import createError from 'http-errors';
import { IUser } from '../models/User.js';

// Extend Express Request to include user
declare global {
  namespace Express {
    interface User extends IUser {}
  }
}

export const authenticate = (
  req: Request,
  res: Response,
  next: NextFunction
): void => {
  passport.authenticate(
    'jwt',
    { session: false },
    (err: Error | null, user: IUser | false) => {
      if (err) {
        return next(err);
      }
      if (!user) {
        return next(createError(401, 'Authentication required'));
      }
      req.user = user;
      next();
    }
  )(req, res, next);
};

export const optionalAuth = (
  req: Request,
  res: Response,
  next: NextFunction
): void => {
  passport.authenticate(
    'jwt',
    { session: false },
    (err: Error | null, user: IUser | false) => {
      if (err) {
        return next(err);
      }
      if (user) {
        req.user = user;
      }
      next();
    }
  )(req, res, next);
};

type Role = 'candidate' | 'interviewer' | 'hiring_manager' | 'org_admin' | 'admin';

const roleHierarchy: Record<Role, number> = {
  candidate: 0,
  interviewer: 1,
  hiring_manager: 2,
  org_admin: 3,
  admin: 4,
};

export const requireRole = (...allowedRoles: Role[]) => {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      return next(createError(401, 'Authentication required'));
    }

    const userRole = req.user.role as Role;

    // Admin always has access
    if (userRole === 'admin') {
      return next();
    }

    // Check if user's role is in the allowed roles
    if (allowedRoles.includes(userRole)) {
      return next();
    }

    // Check role hierarchy - higher roles can access lower role endpoints
    const userRoleLevel = roleHierarchy[userRole] ?? 0;
    const hasAccess = allowedRoles.some(
      (role) => userRoleLevel >= (roleHierarchy[role] ?? 0)
    );

    if (hasAccess) {
      return next();
    }

    next(createError(403, 'Insufficient permissions'));
  };
};

export const requireOrgMember = (
  req: Request,
  _res: Response,
  next: NextFunction
): void => {
  if (!req.user) {
    return next(createError(401, 'Authentication required'));
  }

  const orgId = req.params.orgId || req.body.orgId;

  if (!orgId) {
    return next(createError(400, 'Organization ID required'));
  }

  if (req.user.role === 'admin') {
    return next();
  }

  if (!req.user.orgId || req.user.orgId.toString() !== orgId) {
    return next(createError(403, 'Not a member of this organization'));
  }

  next();
};
