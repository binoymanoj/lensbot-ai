import type { CookieOptions, Request, Response } from 'express';
import { env } from '../../config/env.js';
import type { RequestWithAuth } from '../../middleware/auth.middleware.js';
import {
  claimGuestConversations,
  getUserProfile,
  loginUser,
  loginWithGoogle,
  logoutSession,
  rotateRefreshToken,
  signupUser,
} from './auth.service.js';

const REFRESH_COOKIE_NAME = 'lensbot_refresh';
const REFRESH_COOKIE_MAX_AGE = 7 * 24 * 60 * 60 * 1000;

function getRefreshCookieOptions(): CookieOptions {
  const isProd = env.NODE_ENV === 'production';
  return {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd && !env.COOKIE_DOMAIN ? 'none' : 'lax',
    path: '/api/auth',
    maxAge: REFRESH_COOKIE_MAX_AGE,
    ...(env.COOKIE_DOMAIN ? { domain: env.COOKIE_DOMAIN } : {}),
  };
}

function getRequestMeta(req: Request) {
  return {
    userAgent: req.headers['user-agent'] ?? '',
    ip: req.ip ?? '',
  };
}

export async function handleSignup(req: Request, res: Response): Promise<void> {
  const result = await signupUser(req.body, getRequestMeta(req));
  res.cookie(REFRESH_COOKIE_NAME, result.refreshToken, getRefreshCookieOptions());
  res.status(201).json({
    user: result.user,
    accessToken: result.accessToken,
  });
}

export async function handleLogin(req: Request, res: Response): Promise<void> {
  const result = await loginUser(req.body, getRequestMeta(req));
  res.cookie(REFRESH_COOKIE_NAME, result.refreshToken, getRefreshCookieOptions());
  res.status(200).json({
    user: result.user,
    accessToken: result.accessToken,
  });
}

export async function handleGoogleLogin(req: Request, res: Response): Promise<void> {
  const result = await loginWithGoogle(req.body, getRequestMeta(req));
  res.cookie(REFRESH_COOKIE_NAME, result.refreshToken, getRefreshCookieOptions());
  res.status(200).json({
    user: result.user,
    accessToken: result.accessToken,
  });
}

export async function handleRefresh(req: Request, res: Response): Promise<void> {
  const rawToken = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
  const result = await rotateRefreshToken(rawToken, getRequestMeta(req));
  res.cookie(REFRESH_COOKIE_NAME, result.refreshToken, getRefreshCookieOptions());
  res.status(200).json({
    user: result.user,
    accessToken: result.accessToken,
  });
}

export async function handleLogout(req: Request, res: Response): Promise<void> {
  const rawToken = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
  await logoutSession(rawToken);
  res.clearCookie(REFRESH_COOKIE_NAME, {
    ...getRefreshCookieOptions(),
    maxAge: undefined,
  });
  res.status(200).json({ message: 'Logged out successfully' });
}

export async function handleMe(req: Request, res: Response): Promise<void> {
  const userId = (req as RequestWithAuth).user!.id;
  const user = await getUserProfile(userId);
  res.status(200).json({ user });
}

export async function handleClaimGuest(req: Request, res: Response): Promise<void> {
  const userId = (req as RequestWithAuth).user!.id;
  const result = await claimGuestConversations(userId, req.body.guestSessionId);
  res.status(200).json(result);
}
