import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../lib/errors.js';
import { prisma } from '../lib/prisma.js';
import {
  toUserSession,
  verifyAccessToken,
  type UserSession,
} from '../modules/auth/auth.utils.js';

export interface AuthenticatedRequest extends Request {
  user?: UserSession;
}

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);
const CSRF_EXEMPT_PATHS = new Set([
  '/api/v1/auth/login',
  '/api/v1/auth/forgot-password',
  '/api/v1/auth/verify-otp',
  '/api/v1/auth/reset-password',
  '/api/v1/support/inquiries',
]);

export function verifyCsrf(
  req: Request,
  _res: Response,
  next: NextFunction
): void {
  if (SAFE_METHODS.has(req.method.toUpperCase()) || CSRF_EXEMPT_PATHS.has(req.path)) {
    next();
    return;
  }

  const csrfCookie = req.cookies?.['XSRF-TOKEN'];
  const hasBearer = Boolean(req.headers.authorization?.startsWith('Bearer '));
  if (!csrfCookie || hasBearer) {
    next();
    return;
  }

  const csrfHeader = req.get('X-XSRF-TOKEN');
  if (!csrfHeader || csrfHeader !== csrfCookie) {
    next(new AppError(403, 'CSRF_INVALID', 'Invalid or missing CSRF token.'));
    return;
  }

  next();
}

export async function requireAuth(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization || '';
  let token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';

  if (!token && (req.baseUrl === '/api/v1/events' || req.path === '/events') && typeof req.query.token === 'string') {
    token = req.query.token;
  }

  if (!token) {
    next(new AppError(401, 'UNAUTHORIZED', 'Authentication required.'));
    return;
  }

  try {
    const payload = verifyAccessToken(token);
    const user = await prisma.user.findUnique({ where: { id: payload.sub } });
    if (!user || user.deletedAt || user.accountStatus !== 'Active') {
      next(new AppError(401, 'UNAUTHORIZED', 'Session is no longer valid.'));
      return;
    }
    req.user = toUserSession(user);
    next();
  } catch {
    next(new AppError(401, 'INVALID_TOKEN', 'Access token is invalid or expired.'));
  }
}

export function requireRoles(...allowedRoles: string[]) {
  return (req: AuthenticatedRequest, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new AppError(401, 'UNAUTHORIZED', 'Authentication required.'));
      return;
    }
    const hasRole = req.user.roles.some((r) => allowedRoles.includes(r));
    if (!hasRole) {
      next(new AppError(403, 'FORBIDDEN', 'Insufficient role permissions.'));
      return;
    }
    next();
  };
}
