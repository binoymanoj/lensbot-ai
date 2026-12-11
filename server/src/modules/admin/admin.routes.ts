import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import { Types } from 'mongoose';
import { requireAuth, type RequestWithAuth } from '../../middleware/auth.middleware.js';
import { orgOf, requireMember } from '../../middleware/org.middleware.js';
import { isPlatformOperator } from '../orgs/orgs.service.js';
import { validateRequest } from '../../middleware/validate.middleware.js';
import { AnalyticsEventModel } from '../../models/AnalyticsEvent.model.js';
import { ConversationModel } from '../../models/Conversation.model.js';
import { KnowledgeDocumentModel } from '../../models/KnowledgeDocument.model.js';
import { LlmTraceModel } from '../../models/LlmTrace.model.js';
import { MessageModel } from '../../models/Message.model.js';
import { TicketModel } from '../../models/Ticket.model.js';
import { AppError } from '../../utils/errors.js';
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

export const adminRouter = Router({ mergeParams: true });

const MODEL_KEYS = ['primaryModel', 'routerModel', 'guardModel', 'fallbackModel', 'secondaryFallbackModel'] as const;

// KB Management (Admin only)
adminRouter.use('/kb', kbAdminRouter);

// Agent Ticket Inbox (Agent or Admin)
adminRouter.get('/tickets', requireAuth, requireMember('owner', 'admin', 'agent'), handleAdminListTickets);
adminRouter.get(
  '/tickets/:id',
  requireAuth,
  requireMember('owner', 'admin', 'agent'),
  validateRequest({ params: ticketIdParamSchema }),
  handleAdminGetTicketDetail,
);
adminRouter.post(
  '/tickets/:id/reply',
  requireAuth,
  requireMember('owner', 'admin', 'agent'),
  validateRequest({ params: ticketIdParamSchema, body: agentReplySchema }),
  handleAdminReplyTicket,
);
adminRouter.patch(
  '/tickets/:id/status',
  requireAuth,
  requireMember('owner', 'admin', 'agent'),
  validateRequest({ params: ticketIdParamSchema, body: updateTicketStatusSchema }),
  handleAdminUpdateTicketStatus,
);

// AI & Guardrail Config (Admin only)
adminRouter.get(
  '/ai-config',
  requireAuth,
  requireMember('owner', 'admin'),
  async (req: Request, res: Response) => {
    const config = await getEffectiveAiConfig(String(orgOf(req)._id));
    res.status(200).json({ config });
  },
);

adminRouter.put(
  '/ai-config',
  requireAuth,
  requireMember('owner', 'admin'),
  validateRequest({ body: updateAiConfigSchema }),
  async (req: Request, res: Response) => {
    const userId = (req as RequestWithAuth).user!.id;
    const orgId = String(orgOf(req)._id);
    const current = await getEffectiveAiConfig(orgId);
    const changesModel = MODEL_KEYS.some((key) => req.body[key] !== undefined && req.body[key] !== current[key]);
    if (changesModel && !(await isPlatformOperator(userId))) {
      throw new AppError(403, 'MODEL_CHANGE_RESTRICTED', 'Only the platform operator can change models');
    }
    const config = await updateEffectiveAiConfig(orgId, req.body, userId);
    res.status(200).json({ config });
  },
);

// Operational Analytics (Agent or Admin)
adminRouter.get(
  '/analytics',
  requireAuth,
  requireMember('owner', 'admin', 'agent'),
  async (req: Request, res: Response) => {
    const orgId = orgOf(req)._id;
    const since30d = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

    const [
      totalConversations,
      totalMessages,
      openTickets,
      autoEscalations30d,
      frustratedTurns30d,
      indexedKbDocs,
      totalKbDocs,
      chats30d,
      fallbacks30d,
      guardrailBlocks30d,
      thumbsUp,
      thumbsDown,
      traceAgg,
    ] = await Promise.all([
      ConversationModel.countDocuments({ orgId }),
      MessageModel.countDocuments({ orgId }),
      TicketModel.countDocuments({ orgId, status: { $in: ['open', 'in_progress'] } }),
      TicketModel.countDocuments({ orgId, autoEscalated: true, createdAt: { $gte: since30d } }),
      MessageModel.countDocuments({
        orgId,
        createdAt: { $gte: since30d },
        $or: [
          { 'sentimentMeta.label': { $in: ['frustrated', 'urgent_angry'] } },
          { 'sentimentMeta.frustrationScore': { $gte: 0.7 } },
        ],
      }),
      KnowledgeDocumentModel.countDocuments({ orgId, status: 'indexed' }),
      KnowledgeDocumentModel.countDocuments({ orgId }),
      AnalyticsEventModel.countDocuments({ orgId, eventType: 'chat', createdAt: { $gte: since30d } }),
      AnalyticsEventModel.countDocuments({ orgId, eventType: 'fallback', createdAt: { $gte: since30d } }),
      AnalyticsEventModel.countDocuments({
        orgId,
        eventType: 'guardrail_block',
        createdAt: { $gte: since30d },
      }),
      MessageModel.countDocuments({ orgId, feedback: 'up' }),
      MessageModel.countDocuments({ orgId, feedback: 'down' }),
      LlmTraceModel.aggregate([
        { $match: { orgId, createdAt: { $gte: since30d } } },
        {
          $group: {
            _id: null,
            totalTokens: { $sum: '$tokenUsage.totalTokens' },
            avgLatencyMs: { $avg: '$totalLatencyMs' },
            count: { $sum: 1 },
          },
        },
      ]),
    ]);

    const traceAggStats = (
      Array.isArray(traceAgg) && traceAgg[0]
        ? traceAgg[0]
        : { totalTokens: 0, avgLatencyMs: 0, count: 0 }
    ) as { totalTokens: number; avgLatencyMs: number; count: number };

    res.status(200).json({
      analytics: {
        totalConversations,
        totalMessages,
        openTickets,
        autoEscalations30d,
        frustratedTurns30d,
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
        totalTokens30d: traceAggStats.totalTokens ?? 0,
        avgLatencyMs30d: Math.round(traceAggStats.avgLatencyMs ?? 0),
        tracedTurns30d: traceAggStats.count ?? 0,
      },
    });
  },
);

const traceIdParamSchema = z.object({
  id: z.string().regex(/^[a-fA-F0-9]{24}$/, 'Invalid trace id'),
});

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// LLM Tracing & RAG Inspection (Admin only)
adminRouter.get(
  '/traces',
  requireAuth,
  requireMember('owner', 'admin'),
  async (req: Request, res: Response) => {
    const pageRaw = Number(req.query.page ?? 1);
    const limitRaw = Number(req.query.limit ?? 20);
    const page = Number.isFinite(pageRaw) && pageRaw >= 1 ? Math.floor(pageRaw) : 1;
    const limit =
      Number.isFinite(limitRaw) && limitRaw >= 1 ? Math.min(50, Math.floor(limitRaw)) : 20;

    const orgId = orgOf(req)._id as Types.ObjectId;
    const filter: Record<string, unknown> = { orgId };
    const status = typeof req.query.status === 'string' ? req.query.status.trim() : '';
    if (
      status === 'completed' ||
      status === 'blocked_guardrail' ||
      status === 'out_of_scope' ||
      status === 'error'
    ) {
      filter.status = status;
    }

    const intent = typeof req.query.intent === 'string' ? req.query.intent.trim() : '';
    if (intent) {
      filter['routing.intent'] = intent;
    }

    if (req.query.fallbackOnly === 'true') {
      filter['generation.fallbackUsed'] = true;
    }

    if (req.query.frustratedOnly === 'true') {
      filter['routing.frustrationScore'] = { $gte: 0.7 };
    }

    const search = typeof req.query.search === 'string' ? req.query.search.trim().slice(0, 100) : '';
    if (search) {
      const rx = new RegExp(escapeRegex(search), 'i');
      filter.$or = [
        { userMessage: rx },
        { assistantResponse: rx },
        { 'routing.standaloneQuery': rx },
        { 'generation.model': rx },
      ];
    }

    const since30d = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const skip = (page - 1) * limit;

    const [items, total, recentLatencyDocs, summaryAgg] = await Promise.all([
      LlmTraceModel.find(filter)
        .select('-generation.systemPrompt -rag.chunks.textPreview')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      LlmTraceModel.countDocuments(filter),
      LlmTraceModel.find({ orgId, createdAt: { $gte: since30d } })
        .select('totalLatencyMs')
        .sort({ totalLatencyMs: 1 })
        .limit(1000)
        .lean(),
      LlmTraceModel.aggregate([
        { $match: { orgId, createdAt: { $gte: since30d } } },
        {
          $group: {
            _id: null,
            totalTraces30d: { $sum: 1 },
            totalPromptTokens30d: { $sum: '$tokenUsage.promptTokens' },
            totalCompletionTokens30d: { $sum: '$tokenUsage.completionTokens' },
            totalTokens30d: { $sum: '$tokenUsage.totalTokens' },
            avgLatencyMs: { $avg: '$totalLatencyMs' },
            avgRagLatencyMs: { $avg: '$rag.latencyMs' },
            fallbackCount30d: {
              $sum: { $cond: ['$generation.fallbackUsed', 1, 0] },
            },
            blockedCount30d: {
              $sum: { $cond: [{ $eq: ['$status', 'blocked_guardrail'] }, 1, 0] },
            },
            autoEscalatedCount30d: {
              $sum: { $cond: ['$routing.autoEscalated', 1, 0] },
            },
          },
        },
      ]),
    ]);

    const aggRow = (
      Array.isArray(summaryAgg) && summaryAgg[0]
        ? summaryAgg[0]
        : {
            totalTraces30d: 0,
            totalPromptTokens30d: 0,
            totalCompletionTokens30d: 0,
            totalTokens30d: 0,
            avgLatencyMs: 0,
            avgRagLatencyMs: 0,
            fallbackCount30d: 0,
            blockedCount30d: 0,
            autoEscalatedCount30d: 0,
          }
    ) as {
      totalTraces30d: number;
      totalPromptTokens30d: number;
      totalCompletionTokens30d: number;
      totalTokens30d: number;
      avgLatencyMs: number;
      avgRagLatencyMs: number;
      fallbackCount30d: number;
      blockedCount30d: number;
      autoEscalatedCount30d: number;
    };

    const p95Index =
      recentLatencyDocs.length > 0 ? Math.floor(recentLatencyDocs.length * 0.95) : 0;
    const clampedP95Index = Math.min(p95Index, Math.max(0, recentLatencyDocs.length - 1));
    const p95LatencyMs =
      recentLatencyDocs.length > 0 ? recentLatencyDocs[clampedP95Index]!.totalLatencyMs : 0;

    res.status(200).json({
      items,
      total,
      page,
      limit,
      summary: {
        totalTraces30d: aggRow.totalTraces30d,
        totalPromptTokens30d: aggRow.totalPromptTokens30d,
        totalCompletionTokens30d: aggRow.totalCompletionTokens30d,
        totalTokens30d: aggRow.totalTokens30d,
        avgTokensPerTurn:
          aggRow.totalTraces30d > 0
            ? Math.round(aggRow.totalTokens30d / aggRow.totalTraces30d)
            : 0,
        avgLatencyMs: Math.round(aggRow.avgLatencyMs ?? 0),
        p95LatencyMs,
        avgRagLatencyMs: Math.round(aggRow.avgRagLatencyMs ?? 0),
        fallbackCount30d: aggRow.fallbackCount30d,
        blockedCount30d: aggRow.blockedCount30d,
        autoEscalatedCount30d: aggRow.autoEscalatedCount30d,
      },
    });
  },
);

adminRouter.get(
  '/traces/:id',
  requireAuth,
  requireMember('owner', 'admin'),
  validateRequest({ params: traceIdParamSchema }),
  async (req: Request, res: Response) => {
    const trace = await LlmTraceModel.findOne({ orgId: orgOf(req)._id, _id: String(req.params.id) }).lean();
    if (!trace) {
      throw new AppError(404, 'TRACE_NOT_FOUND', 'LLM trace not found');
    }
    res.status(200).json({ trace });
  },
);
