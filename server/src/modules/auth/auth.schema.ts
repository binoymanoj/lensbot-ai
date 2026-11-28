import { z } from 'zod';

const strongPasswordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(72, 'Password must be at most 72 characters')
  .regex(/[A-Z]/, 'Password must include at least one uppercase letter')
  .regex(/[a-z]/, 'Password must include at least one lowercase letter')
  .regex(/[0-9]/, 'Password must include at least one number')
  .regex(/[^A-Za-z0-9]/, 'Password must include at least one special character');

export const signupSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80),
  email: z.string().trim().email('Valid email is required').toLowerCase(),
  password: strongPasswordSchema,
  guestSessionId: z.string().regex(/^[a-zA-Z0-9_-]{20,80}$/).optional(),
});

export const loginSchema = z.object({
  email: z.string().trim().email('Valid email is required').toLowerCase(),
  password: z.string().min(1, 'Password is required').max(72),
  guestSessionId: z.string().regex(/^[a-zA-Z0-9_-]{20,80}$/).optional(),
});

export const claimGuestSchema = z.object({
  guestSessionId: z.string().regex(/^[a-zA-Z0-9_-]{20,80}$/, 'Invalid guestSessionId'),
});

export const googleLoginSchema = z.object({
  credential: z.string().trim().min(20, 'Valid Google credential token is required').max(4096),
  guestSessionId: z.string().regex(/^[a-zA-Z0-9_-]{20,80}$/).optional(),
});
