import type { NextFunction, Request, Response } from 'express';
import { fromNodeHeaders } from 'better-auth/node';
import { HttpError } from '../../shared/http-error.js';
import { auth } from './auth.service.js';
import type { Permission, Role } from './auth.constants.js';

type AuthSession = NonNullable<Awaited<ReturnType<typeof auth.api.getSession>>>;

declare global {
  namespace Express {
    interface Request {
      authSession?: AuthSession;
    }
  }
}

// Rejects requests without a valid Better Auth session. Session verification
// always happens on the server; client-supplied ids are never trusted.
export async function requireSession(
  req: Request,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const session = await auth.api.getSession({
      headers: fromNodeHeaders(req.headers),
    });

    if (!session) {
      throw new HttpError(401, 'UNAUTHORIZED', 'Authentication required');
    }

    if (session.user.status === 'INACTIVE') {
      throw new HttpError(403, 'ACCOUNT_INACTIVE', 'This account is inactive');
    }

    req.authSession = session;
    next();
  } catch (error) {
    next(error);
  }
}

// Controllers run after requireSession. This narrows the type and keeps one
// source for the unauthorized response.
export function getAuthSession(req: Request): AuthSession {
  if (!req.authSession) {
    throw new HttpError(401, 'UNAUTHORIZED', 'Authentication required');
  }

  return req.authSession;
}

export function getCurrentUser(req: Request) {
  const user = getAuthSession(req).user;

  if (user.status !== 'ACTIVE') {
    throw new HttpError(403, 'ACCOUNT_INACTIVE', 'This account is not active');
  }

  return user;
}

export function requireRole(...roles: Role[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    try {
      const user = getCurrentUser(req);
      if (!roles.includes(user.role as Role)) {
        throw new HttpError(403, 'FORBIDDEN', 'You do not have access to this resource');
      }
      next();
    } catch (error) {
      next(error);
    }
  };
}

export function requirePermission(permission: Permission) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    try {
      const user = getCurrentUser(req);

      // Administrators can read operational data for the departments they manage.
      if (user.role === 'DOYEN' || user.role === 'CHEF_DE_DEPARTEMENT') {
        next();
        return;
      }

      if (user.role !== 'STAFF' || !(user.permissions ?? []).includes(permission)) {
        throw new HttpError(403, 'FORBIDDEN', 'You do not have this permission');
      }

      next();
    } catch (error) {
      next(error);
    }
  };
}
