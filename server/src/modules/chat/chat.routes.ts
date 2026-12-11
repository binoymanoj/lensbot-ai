import { Router } from 'express';
import { optionalAuth } from '../../middleware/auth.middleware.js';
import { chatRateLimiter, guestDailyRateLimiter } from '../../middleware/rateLimit.middleware.js';
import { validateRequest } from '../../middleware/validate.middleware.js';
import {
  handleDeleteConversation,
  handleFeedback,
  handleGetConversation,
  handleListHistory,
  handleSendChat,
} from './chat.controller.js';
import {
  conversationIdParamSchema,
  feedbackSchema,
  messageIdParamSchema,
  sendChatSchema,
} from './chat.schema.js';

export const chatRouter = Router({ mergeParams: true });

chatRouter.use(optionalAuth);

chatRouter.post('/send', chatRateLimiter, guestDailyRateLimiter, validateRequest({ body: sendChatSchema }), handleSendChat);
chatRouter.get('/history', handleListHistory);
chatRouter.get(
  '/conversations/:id',
  validateRequest({ params: conversationIdParamSchema }),
  handleGetConversation,
);
chatRouter.delete(
  '/conversations/:id',
  validateRequest({ params: conversationIdParamSchema }),
  handleDeleteConversation,
);
chatRouter.patch(
  '/messages/:id/feedback',
  validateRequest({ params: messageIdParamSchema, body: feedbackSchema }),
  handleFeedback,
);
