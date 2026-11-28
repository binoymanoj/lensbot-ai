import { z } from 'zod';

const objectIdRegex = /^[a-fA-F0-9]{24}$/;

export const escalateTicketSchema = z.object({
  conversationId: z.string().regex(objectIdRegex, 'Invalid conversationId'),
  subject: z.string().trim().min(3).max(180),
  reason: z.string().trim().min(5).max(1000),
  priority: z.enum(['low', 'medium', 'high']).optional().default('medium'),
  guestEmail: z.string().trim().email().optional(),
});

export const ticketIdParamSchema = z.object({
  id: z.string().regex(objectIdRegex, 'Invalid ticket id'),
});

export const agentReplySchema = z.object({
  message: z.string().trim().min(1).max(3000),
  status: z.enum(['open', 'in_progress', 'resolved']).optional(),
});

export const updateTicketStatusSchema = z.object({
  status: z.enum(['open', 'in_progress', 'resolved']),
  priority: z.enum(['low', 'medium', 'high']).optional(),
});

export const updateGuestEmailSchema = z.object({
  guestEmail: z.string().trim().email('Please provide a valid email address'),
});
