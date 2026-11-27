import { Router } from 'express';
import { optionalAuth, requireAuth } from '../../middleware/auth.middleware.js';
import { escalateRateLimiter } from '../../middleware/rateLimit.middleware.js';
import { validateRequest } from '../../middleware/validate.middleware.js';
import { handleEscalate, handleListMyTickets } from './tickets.controller.js';
import { escalateTicketSchema } from './tickets.schema.js';

export const ticketsRouter = Router();

ticketsRouter.post(
  '/escalate',
  optionalAuth,
  escalateRateLimiter,
  validateRequest({ body: escalateTicketSchema }),
  handleEscalate,
);

ticketsRouter.get('/mine', requireAuth, handleListMyTickets);
