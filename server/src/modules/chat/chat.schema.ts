import { z } from 'zod';

const objectIdRegex = /^[a-fA-F0-9]{24}$/;

export const sendChatSchema = z.object({
  conversationId: z.string().regex(objectIdRegex, 'Invalid conversationId').optional(),
  message: z.string().trim().min(1, 'Message cannot be empty').max(2500),
  stream: z.boolean().optional().default(true),
});

export const conversationIdParamSchema = z.object({
  id: z.string().regex(objectIdRegex, 'Invalid conversation id'),
});

export const messageIdParamSchema = z.object({
  id: z.string().regex(objectIdRegex, 'Invalid message id'),
});

export const feedbackSchema = z.object({
  feedback: z.enum(['up', 'down']).nullable(),
});
