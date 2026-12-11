import rateLimit, { ipKeyGenerator } from 'express-rate-limit';
import type { Request } from 'express';
import type { RequestWithAuth } from './auth.middleware.js';

export const globalRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 200,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: {
      code: 'RATE_LIMITED',
      message: 'Too many requests. Please slow down and try again shortly.',
    },
  },
});

export const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: {
      code: 'AUTH_RATE_LIMITED',
      message: 'Too many authentication attempts. Please wait 15 minutes and try again.',
    },
  },
});

export const chatRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: (req: Request) => ((req as RequestWithAuth).user ? 30 : 12),
  keyGenerator: (req: Request) => {
    const authReq = req as RequestWithAuth;
    if (authReq.user) return `user:${authReq.user.id}`;
    const ipKey = ipKeyGenerator(req.ip ?? '127.0.0.1');
    return `guest:${ipKey}`;
  },
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: {
      code: 'CHAT_RATE_LIMITED',
      message: 'Message rate limit reached. Please wait a moment before sending another message.',
    },
  },
});

/** Stops one anonymous visitor from using up a help desk's daily allowance. */
export const guestDailyRateLimiter = rateLimit({
  windowMs: 24 * 60 * 60 * 1000,
  max: 30,
  skip: (req: Request) => Boolean((req as RequestWithAuth).user),
  keyGenerator: (req: Request) =>
    `guest-day:${ipKeyGenerator(req.ip ?? '127.0.0.1')}:${String(req.params.orgSlug).toLowerCase()}`,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: {
      code: 'GUEST_DAILY_LIMIT',
      message: 'Daily guest message limit reached. Sign in to keep chatting.',
    },
  },
});

export const escalateRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  keyGenerator: (req: Request) => {
    const authReq = req as RequestWithAuth;
    if (authReq.user) return `escalate:user:${authReq.user.id}`;
    const ipKey = ipKeyGenerator(req.ip ?? '127.0.0.1');
    return `escalate:guest:${ipKey}:${authReq.guestSessionId ?? 'anon'}`;
  },
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: {
      code: 'ESCALATE_RATE_LIMITED',
      message: 'Too many ticket escalations. Please wait before submitting another request.',
    },
  },
});
