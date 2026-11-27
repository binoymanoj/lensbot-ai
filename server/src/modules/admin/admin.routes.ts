import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import { requireAuth, requireRole, type RequestWithAuth } from '../../middleware/auth.middleware.js';
import { validateRequest } from '../../middleware/validate.middleware.js';
import { AnalyticsEventModel } from '../../models/AnalyticsEvent.model.js';
import { ConversationModel } from '../../models/Conversation.model.js';
import { KnowledgeDocumentModel } from '../../models/KnowledgeDocument.model.js';
import { MessageModel } from '../../models/Message.model.js';
import { TicketModel } from '../../models/Ticket.model.js';
import { getEffectiveAiConfig, updateEffectiveAiConfig } from '../ai/aiConfig.service.js';
import { kbAdminRouter } from '../kb/kb.routes.js';
import {
  handleAdminGetTicketDetail,
  handleAdminListTickets,
  handleAdminReplyTicket,
  handleAdminUpdateTicketStatus,
} from '../tickets/tickets.controller.js';
import {
  agentReplySchema,
  ticketIdParamSchema,
  updateTicketStatusSchema,
} from '../tickets/tickets.schema.js';

const updateAiConfigSchema = z.object({
  primaryModel: z.string().trim().min(2).max(120).optional(),
  routerModel: z.string().trim().min(2).max(120).optional(),
  guardModel: z.string().trim().min(2).max(120).optional(),
  fallbackModel: z.string().trim().min(2).max(120).optional(),
  secondaryFallbackModel: z.string().trim().min(2).max(120).optional(),
  temperature: z.number().min(0).max(1.5).optional(),
  ragTopK: z.number().int().min(1).max(20).optional(),
  ragScoreThreshold: z.number().min(0).max(1).optional(),
  guardrailStrictness: z.enum(['strict', 'balanced']).optional(),
  customSystemAddendum: z.string().max(1500).optional(),
});

export const adminRouter = Router();

// KB Management (Admin only)
adminRouter.use('/kb', kbAdminRouter);

// Agent Ticket Inbox (Agent or Admin)
adminRouter.get('/tickets', requireAuth, requireRole('admin', 'agent'), handleAdminListTickets);
adminRouter.get(
  '/tickets/:id',
  requireAuth,
  requireRole('admin', 'agent'),
  validateRequest({ params: ticketIdParamSchema }),
  handleAdminGetTicketDetail,
);
adminRouter.post(
  '/tickets/:id/reply',
  requireAuth,
  requireRole('admin', 'agent'),
  validateRequest({ params: ticketIdParamSchema, body: agentReplySchema }),
  handleAdminReplyTicket,
);
adminRouter.patch(
  '/tickets/:id/status',
  requireAuth,
  requireRole('admin', 'agent'),
  validateRequest({ params: ticketIdParamSchema, body: updateTicketStatusSchema }),
  handleAdminUpdateTicketStatus,
);

// AI & Guardrail Config (Admin only)
adminRouter.get(
  '/ai-config',
  requireAuth,
  requireRole('admin'),
  async (_req: Request, res: Response) => {
    const config = await getEffectiveAiConfig();
    res.status(200).json({ config });
  },
);

adminRouter.put(
  '/ai-config',
  requireAuth,
  requireRole('admin'),
  validateRequest({ body: updateAiConfigSchema }),
  async (req: Request, res: Response) => {
    const userId = (req as RequestWithAuth).user!.id;
    const config = await updateEffectiveAiConfig(req.body, userId);
    res.status(200).json({ config });
  },
);

// Operational Analytics (Agent or Admin)
adminRouter.get(
  '/analytics',
  requireAuth,
  requireRole('admin', 'agent'),
  async (_req: Request, res: Response) => {
    const since30d = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

    const [
      totalConversations,
      totalMessages,
      openTickets,
      indexedKbDocs,
      totalKbDocs,
      chats30d,
      fallbacks30d,
      guardrailBlocks30d,
      thumbsUp,
      thumbsDown,
    ] = await Promise.all([
      ConversationModel.countDocuments(),
      MessageModel.countDocuments(),
      TicketModel.countDocuments({ status: { $in: ['open', 'in_progress'] } }),
      KnowledgeDocumentModel.countDocuments({ status: 'indexed' }),
      KnowledgeDocumentModel.countDocuments(),
      AnalyticsEventModel.countDocuments({ eventType: 'chat', createdAt: { $gte: since30d } }),
      AnalyticsEventModel.countDocuments({ eventType: 'fallback', createdAt: { $gte: since30d } }),
      AnalyticsEventModel.countDocuments({
        eventType: 'guardrail_block',
        createdAt: { $gte: since30d },
      }),
      MessageModel.countDocuments({ feedback: 'up' }),
      MessageModel.countDocuments({ feedback: 'down' }),
    ]);

    res.status(200).json({
      analytics: {
        totalConversations,
        totalMessages,
        openTickets,
        indexedKbDocs,
        totalKbDocs,
        chats30d,
        fallbacks30d,
        guardrailBlocks30d,
        fallbackRatePct: chats30d > 0 ? Number(((fallbacks30d / chats30d) * 100).toFixed(1)) : 0,
        guardrailBlockRatePct:
          chats30d > 0 ? Number(((guardrailBlocks30d / chats30d) * 100).toFixed(1)) : 0,
        thumbsUp,
        thumbsDown,
      },
    });
  },
);
