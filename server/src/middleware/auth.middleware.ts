import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import type { UserRole } from '../models/User.model.js';
import { AppError } from '../utils/errors.js';

export interface AuthUser {
  id: string;
  role: UserRole;
}

export interface RequestWithAuth extends Request {
  user?: AuthUser;
  guestSessionId?: string;
}

interface AccessPayload {
  sub: string;
  role: UserRole;
  type: 'access';
}

const GUEST_ID_REGEX = /^[a-zA-Z0-9_-]{20,80}$/;

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    return null;
  }
  return header.slice(7).trim() || null;
}

export function requireAuth(req: Request, _res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  if (!token) {
    throw new AppError(401, 'UNAUTHORIZED', 'Authentication token is required');
  }

  try {
    const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET) as AccessPayload;
    if (decoded.type !== 'access' || !decoded.sub) {
      throw new AppError(401, 'INVALID_TOKEN', 'Invalid access token');
    }
    (req as RequestWithAuth).user = { id: decoded.sub, role: decoded.role };
    next();
  } catch (err) {
    if (err instanceof AppError) throw err;
    throw new AppError(401, 'TOKEN_EXPIRED', 'Access token is invalid or expired');
  }
}

export function optionalAuth(req: Request, _res: Response, next: NextFunction): void {
  const authReq = req as RequestWithAuth;
  const token = extractBearerToken(req);

  if (token) {
    try {
      const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET) as AccessPayload;
      if (decoded.type === 'access' && decoded.sub) {
        authReq.user = { id: decoded.sub, role: decoded.role };
      }
    } catch {
      throw new AppError(401, 'TOKEN_EXPIRED', 'Access token is invalid or expired');
    }
  }

  const rawGuestId = req.headers['x-guest-session-id'];
  const guestId = Array.isArray(rawGuestId) ? rawGuestId[0] : rawGuestId;
  if (guestId && GUEST_ID_REGEX.test(guestId)) {
    authReq.guestSessionId = guestId;
  }

  if (!authReq.user && !authReq.guestSessionId) {
    throw new AppError(
      401,
      'SESSION_REQUIRED',
      'Authentication token or valid x-guest-session-id header is required',
    );
  }

  next();
}

export function requireRole(...allowedRoles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const user = (req as RequestWithAuth).user;
    if (!user) {
      throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
    }
    if (!allowedRoles.includes(user.role)) {
      throw new AppError(403, 'FORBIDDEN', 'You do not have permission to access this resource');
    }
    next();
  };
}

export function assertTrustedOrigin(req: Request, _res: Response, next: NextFunction): void {
  const originHeader = req.headers.origin;
  const refererHeader = req.headers.referer;

  let requestOrigin: string | null = null;
  if (originHeader) {
    requestOrigin = originHeader;
  } else if (refererHeader) {
    try {
      requestOrigin = new URL(refererHeader).origin;
    } catch {
      requestOrigin = null;
    }
  }

  if (requestOrigin && !env.ALLOWED_ORIGINS_LIST.includes(requestOrigin)) {
    throw new AppError(403, 'CSRF_ORIGIN_BLOCKED', 'Cross-origin request blocked');
  }

  if (env.NODE_ENV === 'production' && !requestOrigin && req.headers['x-requested-with'] !== 'fetch') {
    throw new AppError(403, 'CSRF_HEADER_REQUIRED', 'Trusted origin or X-Requested-With header required');
  }

  next();
}
