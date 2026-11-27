import type { RequestWithAuth } from '../../middleware/auth.middleware.js';
import { AnalyticsEventModel } from '../../models/AnalyticsEvent.model.js';
import { ConversationModel, type IConversation } from '../../models/Conversation.model.js';
import { MessageModel, type ICitation, type IMessage } from '../../models/Message.model.js';
import { AppError } from '../../utils/errors.js';
import { normalizeTextInput } from '../../utils/sanitize.js';
import { getEffectiveAiConfig } from '../ai/aiConfig.service.js';
import {
  checkInputGuardrail,
  classifyIntentAndScope,
  sanitizeOutputText,
} from '../ai/guardrails.js';
import {
  ensureAnyLlmConfigured,
  streamChatCompletion,
  type ChatMessageParam,
} from '../ai/llmRouter.js';
import { buildGroundedSystemPrompt, GENERAL_GREETING_PROMPT } from '../ai/prompts.js';
import { retrieveContext } from '../ai/rag.service.js';

export type ChatSseCallback = (event: string, data: Record<string, unknown>) => void;

function buildOwnerFilter(authReq: RequestWithAuth) {
  if (authReq.user) {
    return { userId: authReq.user.id };
  }
  return { guestSessionId: authReq.guestSessionId! };
}

async function resolveConversation(
  authReq: RequestWithAuth,
  conversationId: string | undefined,
  firstMessage: string,
): Promise<IConversation> {
  if (conversationId) {
    const conv = await ConversationModel.findOne({
      _id: conversationId,
      ...buildOwnerFilter(authReq),
    });
    if (!conv) {
      throw new AppError(404, 'CONVERSATION_NOT_FOUND', 'Conversation not found');
    }
    return conv;
  }

  const title = firstMessage.length > 64 ? `${firstMessage.slice(0, 61)}...` : firstMessage;
  return ConversationModel.create({
    userId: authReq.user?.id ?? null,
    guestSessionId: authReq.user ? null : authReq.guestSessionId ?? null,
    title,
    status: 'active',
    messageCount: 0,
    lastMessageAt: new Date(),
  });
}

async function emitAndSaveBlockedResponse(params: {
  conv: IConversation;
  startedAt: number;
  layer: 'input_guard' | 'scope_router';
  category: string;
  model: string;
  reply: string;
  emit: ChatSseCallback;
}): Promise<IMessage> {
  const conversationId = String(params.conv._id);
  const latencyMs = Date.now() - params.startedAt;

  params.emit('meta', {
    conversationId,
    provider: 'guardrail',
    model: params.model,
    fallbackUsed: false,
  });
  params.emit('guardrail', {
    blocked: true,
    layer: params.layer,
    category: params.category,
    message: params.reply,
  });
  params.emit('delta', { text: params.reply });

  const assistantMessage = await MessageModel.create({
    conversationId: params.conv._id,
    role: 'assistant',
    content: params.reply,
    guardrailMeta: {
      blocked: true,
      layer: params.layer,
      category: params.category,
    },
    aiMeta: {
      provider: 'guardrail',
      model: params.model,
      fallbackUsed: false,
      latencyMs,
    },
  });

  await finalizeConversationAndAnalytics({
    conv: params.conv,
    assistantMessageId: String(assistantMessage._id),
    latencyMs,
    blockedReason: params.category,
    fallbackUsed: false,
  });

  params.emit('done', {
    messageId: String(assistantMessage._id),
    latencyMs,
  });

  return assistantMessage;
}

export async function processChatMessage(options: {
  authReq: RequestWithAuth;
  conversationId?: string;
  rawMessage: string;
  emit: ChatSseCallback;
  signal?: AbortSignal;
}): Promise<{
  conversationId: string;
  userMessage: IMessage;
  assistantMessage: IMessage;
}> {
  const startedAt = Date.now();
  const messageText = normalizeTextInput(options.rawMessage);
  const config = await getEffectiveAiConfig();

  // Check input guardrail & AI availability before persisting messages to avoid orphan turns
  const inputCheck = await checkInputGuardrail(messageText, config);
  if (!inputCheck.blocked) {
    ensureAnyLlmConfigured();
  }

  const conv = await resolveConversation(options.authReq, options.conversationId, messageText);
  const conversationId = String(conv._id);

  const userMessage = await MessageModel.create({
    conversationId: conv._id,
    role: 'user',
    content: messageText,
  });

  // Layer 1: Input Guardrail & Prompt Injection Check
  if (inputCheck.blocked) {
    const assistantMessage = await emitAndSaveBlockedResponse({
      conv,
      startedAt,
      layer: 'input_guard',
      category: inputCheck.reason ?? 'prompt_injection',
      model: config.guardModel,
      reply: inputCheck.reply!,
      emit: options.emit,
    });
    return { conversationId, userMessage, assistantMessage };
  }

  // Load recent turns for conversational context (exclude current user message)
  const recentDocs = await MessageModel.find({ conversationId: conv._id })
    .sort({ createdAt: -1 })
    .limit(9)
    .lean();

  const recentHistory: ChatMessageParam[] = recentDocs
    .filter((m) => String(m._id) !== String(userMessage._id))
    .slice(0, 8)
    .reverse()
    .filter((m) => m.role === 'user' || m.role === 'assistant')
    .map((m) => ({
      role: m.role as 'user' | 'assistant',
      content: m.content,
    }));

  // Layer 2: Scope & Intent Router
  const route = await classifyIntentAndScope(messageText, recentHistory, config);

  if (route.intent === 'OUT_OF_SCOPE') {
    const assistantMessage = await emitAndSaveBlockedResponse({
      conv,
      startedAt,
      layer: 'scope_router',
      category: 'out_of_scope',
      model: config.routerModel,
      reply: route.outOfScopeReply!,
      emit: options.emit,
    });
    return { conversationId, userMessage, assistantMessage };
  }

  // Layer 3: RAG Retrieval (skip vector lookup for simple greetings)
  let citations: ICitation[] = [];
  let systemPrompt = GENERAL_GREETING_PROMPT;
  let suggestEscalation = route.intent === 'ESCALATE_HUMAN';

  if (route.intent === 'VIRALLENS_IN_SCOPE' || route.intent === 'ESCALATE_HUMAN') {
    const retrieval = await retrieveContext(
      route.standaloneQuery,
      config.ragTopK,
      config.ragScoreThreshold,
    );
    citations = retrieval.chunks.map(({ docId, title, category, sourceUrl, score }) => ({
      docId,
      title,
      category,
      sourceUrl,
      score,
    }));
    systemPrompt = buildGroundedSystemPrompt(retrieval.chunks, config.customSystemAddendum);

    if (retrieval.chunks.length === 0) {
      suggestEscalation = true;
    }
  }

  if (citations.length > 0) {
    options.emit('sources', { citations });
  }
  if (suggestEscalation) {
    options.emit('escalate_suggested', {
      reason:
        route.intent === 'ESCALATE_HUMAN'
          ? 'You requested to speak with a human specialist.'
          : 'This specific detail may require a ViralLens team specialist.',
    });
  }

  // Stream LLM completion (Groq primary -> OpenRouter fallback)
  let rawContent = '';
  let finalProvider = 'groq';
  let finalModel = config.primaryModel;
  let fallbackUsed = false;
  let metaEmitted = false;

  const llmMessages: ChatMessageParam[] = [
    { role: 'system', content: systemPrompt },
    ...recentHistory.slice(-6),
    { role: 'user', content: messageText },
  ];

  for await (const chunk of streamChatCompletion({
    messages: llmMessages,
    groqModel: config.primaryModel,
    openRouterModels: [config.fallbackModel, config.secondaryFallbackModel],
    temperature: config.temperature,
    maxTokens: 1024,
    signal: options.signal,
  })) {
    finalProvider = chunk.provider;
    finalModel = chunk.model;
    fallbackUsed = chunk.fallbackUsed;

    if (!metaEmitted) {
      metaEmitted = true;
      options.emit('meta', {
        conversationId,
        provider: finalProvider,
        model: finalModel,
        fallbackUsed,
      });
    }

    if (chunk.type === 'delta' && chunk.text) {
      rawContent += chunk.text;
      options.emit('delta', { text: chunk.text });
    }
  }

  // Layer 4: Output Safety & Leak Guard
  const { sanitized, leaked } = sanitizeOutputText(rawContent.trim() || 'How can I assist you with ViralLens today?');

  const assistantMessage = await MessageModel.create({
    conversationId: conv._id,
    role: 'assistant',
    content: sanitized,
    citations,
    guardrailMeta: {
      blocked: false,
      layer: leaked ? 'output_guard' : 'none',
      category: leaked ? 'sanitized_output' : 'ok',
    },
    aiMeta: {
      provider: finalProvider,
      model: finalModel,
      fallbackUsed,
      latencyMs: Date.now() - startedAt,
    },
  });

  await finalizeConversationAndAnalytics({
    conv,
    assistantMessageId: String(assistantMessage._id),
    latencyMs: Date.now() - startedAt,
    fallbackUsed,
    provider: finalProvider,
    model: finalModel,
  });

  options.emit('done', {
    messageId: String(assistantMessage._id),
    latencyMs: Date.now() - startedAt,
    provider: finalProvider,
    model: finalModel,
    fallbackUsed,
  });

  return { conversationId, userMessage, assistantMessage };
}

async function finalizeConversationAndAnalytics(params: {
  conv: IConversation;
  assistantMessageId: string;
  latencyMs: number;
  fallbackUsed: boolean;
  blockedReason?: string;
  provider?: string;
  model?: string;
}): Promise<void> {
  await ConversationModel.updateOne(
    { _id: params.conv._id },
    { $inc: { messageCount: 2 }, $set: { lastMessageAt: new Date() } },
  );

  const events: Array<{ eventType: 'chat' | 'fallback' | 'guardrail_block'; metadata: Record<string, unknown> }> = [
    {
      eventType: 'chat',
      metadata: {
        conversationId: String(params.conv._id),
        latencyMs: params.latencyMs,
        provider: params.provider ?? 'guardrail',
        model: params.model ?? '',
      },
    },
  ];

  if (params.fallbackUsed) {
    events.push({
      eventType: 'fallback',
      metadata: { provider: params.provider, model: params.model },
    });
  }

  if (params.blockedReason) {
    events.push({
      eventType: 'guardrail_block',
      metadata: { reason: params.blockedReason },
    });
  }

  await AnalyticsEventModel.insertMany(events);
}

export async function listUserConversations(authReq: RequestWithAuth, page = 1, limit = 25) {
  const filter = buildOwnerFilter(authReq);
  const skip = (page - 1) * limit;

  const [items, total] = await Promise.all([
    ConversationModel.find(filter).sort({ lastMessageAt: -1 }).skip(skip).limit(limit).lean(),
    ConversationModel.countDocuments(filter),
  ]);

  return { items, total, page, limit };
}

export async function getConversationWithMessages(authReq: RequestWithAuth, conversationId: string) {
  const filter = { _id: conversationId, ...buildOwnerFilter(authReq) };
  const conversation = await ConversationModel.findOne(filter).lean();
  if (!conversation) {
    throw new AppError(404, 'CONVERSATION_NOT_FOUND', 'Conversation not found');
  }

  const messages = await MessageModel.find({ conversationId: conversation._id })
    .sort({ createdAt: 1 })
    .lean();

  return { conversation, messages };
}

export async function deleteConversation(authReq: RequestWithAuth, conversationId: string) {
  const filter = { _id: conversationId, ...buildOwnerFilter(authReq) };
  const conversation = await ConversationModel.findOneAndDelete(filter);
  if (!conversation) {
    throw new AppError(404, 'CONVERSATION_NOT_FOUND', 'Conversation not found');
  }

  await MessageModel.deleteMany({ conversationId: conversation._id });
  return { deleted: true };
}

export async function setMessageFeedback(
  authReq: RequestWithAuth,
  messageId: string,
  feedback: 'up' | 'down' | null,
) {
  const msg = await MessageModel.findById(messageId);
  if (!msg) {
    throw new AppError(404, 'MESSAGE_NOT_FOUND', 'Message not found');
  }

  const conv = await ConversationModel.findOne({
    _id: msg.conversationId,
    ...buildOwnerFilter(authReq),
  });
  if (!conv) {
    throw new AppError(403, 'FORBIDDEN', 'You do not have access to this message');
  }

  msg.feedback = feedback;
  await msg.save();

  if (feedback) {
    await AnalyticsEventModel.create({
      eventType: 'feedback',
      metadata: { messageId: String(msg._id), feedback },
    });
  }

  return msg;
}
