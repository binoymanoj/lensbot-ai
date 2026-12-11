import { Router } from 'express';
import { optionalAuth, requireAuth } from '../../middleware/auth.middleware.js';
import { escalateRateLimiter } from '../../middleware/rateLimit.middleware.js';
import { validateRequest } from '../../middleware/validate.middleware.js';
import { handleEscalate, handleListMyTickets, handleUpdateTicketGuestEmail } from './tickets.controller.js';
import { escalateTicketSchema, ticketIdParamSchema, updateGuestEmailSchema } from './tickets.schema.js';

export const ticketsRouter = Router({ mergeParams: true });

ticketsRouter.post(
  '/escalate',
  optionalAuth,
  escalateRateLimiter,
  validateRequest({ body: escalateTicketSchema }),
  handleEscalate,
);

ticketsRouter.patch(
  '/:id/guest-email',
  optionalAuth,
  validateRequest({ params: ticketIdParamSchema, body: updateGuestEmailSchema }),
  handleUpdateTicketGuestEmail,
);

ticketsRouter.get('/mine', requireAuth, handleListMyTickets);
