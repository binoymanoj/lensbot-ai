import { Router } from 'express';
import { assertTrustedOrigin, requireAuth } from '../../middleware/auth.middleware.js';
import { authRateLimiter } from '../../middleware/rateLimit.middleware.js';
import { validateRequest } from '../../middleware/validate.middleware.js';
import {
  handleClaimGuest,
  handleLogin,
  handleLogout,
  handleMe,
  handleRefresh,
  handleSignup,
} from './auth.controller.js';
import { claimGuestSchema, loginSchema, signupSchema } from './auth.schema.js';

export const authRouter = Router();

authRouter.post('/signup', authRateLimiter, validateRequest({ body: signupSchema }), handleSignup);
authRouter.post('/login', authRateLimiter, validateRequest({ body: loginSchema }), handleLogin);
authRouter.post('/refresh', authRateLimiter, assertTrustedOrigin, handleRefresh);
authRouter.post('/logout', assertTrustedOrigin, handleLogout);
authRouter.get('/me', requireAuth, handleMe);
authRouter.post(
  '/claim-guest',
  requireAuth,
  validateRequest({ body: claimGuestSchema }),
  handleClaimGuest,
);
