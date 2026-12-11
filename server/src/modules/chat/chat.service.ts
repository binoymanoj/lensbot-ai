import type { RequestWithAuth } from '../../middleware/auth.middleware.js';
import type { IOrganization } from '../../models/Organization.model.js';
import { consumeDailyMessage } from '../orgs/orgs.service.js';
import { AnalyticsEventModel } from '../../models/AnalyticsEvent.model.js';
import { ConversationModel, type IConversation } from '../../models/Conversation.model.js';
import {
  LlmTraceModel,
  type ITraceRagChunk,
  type ITraceSpan,
  type TraceStatus,
} from '../../models/LlmTrace.model.js';
import {
  MessageModel,
  type ICitation,
  type IMessage,
  type ISentimentMeta,
} from '../../models/Message.model.js';
import { AppError } from '../../utils/errors.js';
import { logger } from '../../utils/logger.js';
import { normalizeTextInput } from '../../utils/sanitize.js';
import { getEffectiveAiConfig } from '../ai/aiConfig.service.js';
import {
  checkInputGuardrail,
  classifyIntentAndScope,
  generateFollowUpChipsDetailed,
  sanitizeOutputText,
} from '../ai/guardrails.js';
import {
  ensureAnyLlmConfigured,
  streamChatCompletion,
  type ChatMessageParam,
  type TokenUsage,
} from '../ai/llmRouter.js';
import { buildGroundedSystemPrompt, buildGreetingPrompt } from '../ai/prompts.js';
import { retrieveContext } from '../ai/rag.service.js';
import { autoEscalateFrustratedConversation } from '../tickets/tickets.service.js';

export type ChatSseCallback = (event: string, data: Record<string, unknown>) => void;

function buildOwnerFilter(authReq: RequestWithAuth) {
  if (authReq.user) {
    return { userId: authReq.user.id };
  }
  return { guestSessionId: authReq.guestSessionId! };
}

async function resolveConversation(
  orgId: IOrganization['_id'],
  authReq: RequestWithAuth,
  conversationId: string | undefined,
  firstMessage: string,
): Promise<IConversation> {
  if (conversationId) {
    const conv = await ConversationModel.findOne({
      orgId,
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
    orgId,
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
  followUps?: string[];
  sentimentMeta?: ISentimentMeta;
  emit: ChatSseCallback;
}): Promise<IMessage> {
  const conversationId = String(params.conv._id);
  const latencyMs = Date.now() - params.startedAt;
  const followUps = params.followUps ?? [];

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
    orgId: params.conv.orgId,
    conversationId: params.conv._id,
    role: 'assistant',
    content: params.reply,
    followUps,
    sentimentMeta: params.sentimentMeta,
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

  if (followUps.length > 0) {
    params.emit('followups', { followUps });
  }

  params.emit('done', {
    messageId: String(assistantMessage._id),
    latencyMs,
  });

  return assistantMessage;
}

async function saveLlmTraceSafe(payload: {
  orgId: IOrganization['_id'];
  conversationId: IConversation['_id'];
  userMessageId: IMessage['_id'];
  assistantMessageId: IMessage['_id'];
  userMessage: string;
  assistantResponse: string;
  status: TraceStatus;
  totalLatencyMs: number;
  usages: Array<TokenUsage | undefined>;
  routing: {
    guardBlocked: boolean;
    guardReason: string;
    guardScore: number | null;
    guardLatencyMs: number;
    intent: string;
    standaloneQuery: string;
    routerReason: string;
    routerLatencyMs: number;
    routerProvider: string;
    routerModel: string;
    sentiment: string;
    frustrationScore: number;
    autoEscalated: boolean;
    escalatedTicketId: string | null;
  };
  rag: {
    mode: 'qdrant' | 'mongo_text' | 'none' | 'skipped';
    queryUsed: string;
    topK: number;
    scoreThreshold: number;
    latencyMs: number;
    chunks: ITraceRagChunk[];
  };
  generation: {
    provider: string;
    model: string;
    fallbackUsed: boolean;
    temperature: number;
    empathyMode: boolean;
    latencyMs: number;
    systemPrompt: string;
    historyTurnsCount: number;
    outputLeaked: boolean;
    followUps: string[];
  };
  steps: ITraceSpan[];
}): Promise<void> {
  try {
    let promptTokens = 0;
    let completionTokens = 0;
    let totalTokens = 0;
    let estimated = false;

    for (const usage of payload.usages) {
      if (!usage) continue;
      promptTokens += usage.promptTokens;
      completionTokens += usage.completionTokens;
      totalTokens += usage.totalTokens;
      if (usage.estimated) estimated = true;
    }

    await LlmTraceModel.create({
      orgId: payload.orgId,
      conversationId: payload.conversationId,
      userMessageId: payload.userMessageId,
      assistantMessageId: payload.assistantMessageId,
      userMessage: payload.userMessage.slice(0, 2000),
      assistantResponse: payload.assistantResponse.slice(0, 6000),
      status: payload.status,
      totalLatencyMs: payload.totalLatencyMs,
      tokenUsage: {
        promptTokens,
        completionTokens,
        totalTokens,
        estimated,
      },
      routing: payload.routing,
      rag: {
        ...payload.rag,
        matchedCount: payload.rag.chunks.length,
      },
      generation: {
        ...payload.generation,
        systemPrompt: payload.generation.systemPrompt.slice(0, 12000),
      },
      steps: payload.steps,
    });
  } catch (err) {
    logger.warn({ err, conversationId: String(payload.conversationId) }, 'Failed to persist LLM trace');
  }
}

export async function processChatMessage(options: {
  org: IOrganization;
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
  const { org } = options;
  const config = await getEffectiveAiConfig(String(org._id));

  // Ownership first, then the allowance, so a refused request costs no model call and leaves nothing behind.
  const existing = options.conversationId
    ? await resolveConversation(org._id, options.authReq, options.conversationId, messageText)
    : null;
  await consumeDailyMessage(org);

  // Check input guardrail & AI availability before persisting messages to avoid orphan turns
  const inputCheck = await checkInputGuardrail(messageText, config, org);
  if (!inputCheck.blocked) {
    ensureAnyLlmConfigured();
  }

  const conv = existing ?? (await resolveConversation(org._id, options.authReq, undefined, messageText));
  const conversationId = String(conv._id);

  const userMessage = await MessageModel.create({
    orgId: org._id,
    conversationId: conv._id,
    role: 'user',
    content: messageText,
  });

  const steps: ITraceSpan[] = [];
  const turnUsages: Array<TokenUsage | undefined> = [];

  steps.push({
    name: 'input_guard',
    provider: inputCheck.guardScore !== null && inputCheck.guardScore !== undefined ? 'groq' : 'heuristic',
    model: config.guardModel,
    latencyMs: inputCheck.latencyMs ?? 0,
    promptTokens: inputCheck.usage?.promptTokens,
    completionTokens: inputCheck.usage?.completionTokens,
    totalTokens: inputCheck.usage?.totalTokens,
    status: inputCheck.blocked ? 'blocked' : 'ok',
    detail: inputCheck.reason ?? (inputCheck.guardScore !== null && inputCheck.guardScore !== undefined ? `score=${inputCheck.guardScore}` : 'clean'),
  });
  turnUsages.push(inputCheck.usage);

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
    await saveLlmTraceSafe({
      orgId: org._id,
      conversationId: conv._id,
      userMessageId: userMessage._id,
      assistantMessageId: assistantMessage._id,
      userMessage: messageText,
      assistantResponse: inputCheck.reply!,
      status: 'blocked_guardrail',
      totalLatencyMs: Date.now() - startedAt,
      usages: turnUsages,
      routing: {
        guardBlocked: true,
        guardReason: inputCheck.reason ?? 'prompt_injection',
        guardScore: inputCheck.guardScore ?? null,
        guardLatencyMs: inputCheck.latencyMs ?? 0,
        intent: 'BLOCKED',
        standaloneQuery: '',
        routerReason: inputCheck.reason ?? 'prompt_injection',
        routerLatencyMs: 0,
        routerProvider: 'guardrail',
        routerModel: config.guardModel,
        sentiment: 'neutral',
        frustrationScore: 0,
        autoEscalated: false,
        escalatedTicketId: null,
      },
      rag: {
        mode: 'skipped',
        queryUsed: '',
        topK: config.ragTopK,
        scoreThreshold: config.ragScoreThreshold,
        latencyMs: 0,
        chunks: [],
      },
      generation: {
        provider: 'guardrail',
        model: config.guardModel,
        fallbackUsed: false,
        temperature: 0,
        empathyMode: false,
        latencyMs: 0,
        systemPrompt: '',
        historyTurnsCount: 0,
        outputLeaked: false,
        followUps: [],
      },
      steps,
    });
    return { conversationId, userMessage, assistantMessage };
  }

  // Load recent turns for conversational context (exclude current user message)
  const recentDocs = await MessageModel.find({ orgId: org._id, conversationId: conv._id })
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

  const recentThumbsDownCount = recentDocs.filter((m) => m.feedback === 'down').length;

  // Layer 2: Scope, Intent & Sentiment Router
  const route = await classifyIntentAndScope(
    messageText,
    recentHistory,
    config,
    org,
    recentThumbsDownCount,
  );
  turnUsages.push(route.usage);
  steps.push({
    name: 'scope_sentiment_router',
    provider: route.provider,
    model: route.model,
    latencyMs: route.latencyMs ?? 0,
    promptTokens: route.usage?.promptTokens,
    completionTokens: route.usage?.completionTokens,
    totalTokens: route.usage?.totalTokens,
    status: route.fallbackUsed ? 'fallback' : 'ok',
    detail: `intent=${route.intent}, sentiment=${route.sentiment} (${route.frustrationScore})`,
  });

  const sentimentMeta: ISentimentMeta = {
    label: route.sentiment,
    frustrationScore: route.frustrationScore,
  };

  if (route.intent === 'OUT_OF_SCOPE') {
    const recoveryFollowUpsMeta = await generateFollowUpChipsDetailed({
      intent: 'OUT_OF_SCOPE',
      userMessage: messageText,
      assistantReply: route.outOfScopeReply!,
      citationTitles: [],
      config,
      org,
    });
    steps.push({
      name: 'followup_chips',
      provider: recoveryFollowUpsMeta.provider,
      model: recoveryFollowUpsMeta.model,
      latencyMs: recoveryFollowUpsMeta.latencyMs,
      status: 'ok',
      detail: `${recoveryFollowUpsMeta.followUps.length} recovery chips`,
    });
    const assistantMessage = await emitAndSaveBlockedResponse({
      conv,
      startedAt,
      layer: 'scope_router',
      category: 'out_of_scope',
      model: config.routerModel,
      reply: route.outOfScopeReply!,
      followUps: recoveryFollowUpsMeta.followUps,
      sentimentMeta,
      emit: options.emit,
    });
    await saveLlmTraceSafe({
      orgId: org._id,
      conversationId: conv._id,
      userMessageId: userMessage._id,
      assistantMessageId: assistantMessage._id,
      userMessage: messageText,
      assistantResponse: route.outOfScopeReply!,
      status: 'out_of_scope',
      totalLatencyMs: Date.now() - startedAt,
      usages: turnUsages,
      routing: {
        guardBlocked: false,
        guardReason: '',
        guardScore: inputCheck.guardScore ?? null,
        guardLatencyMs: inputCheck.latencyMs ?? 0,
        intent: route.intent,
        standaloneQuery: route.standaloneQuery,
        routerReason: route.reason,
        routerLatencyMs: route.latencyMs ?? 0,
        routerProvider: route.provider ?? 'groq',
        routerModel: route.model ?? config.routerModel,
        sentiment: route.sentiment,
        frustrationScore: route.frustrationScore,
        autoEscalated: false,
        escalatedTicketId: null,
      },
      rag: {
        mode: 'skipped',
        queryUsed: route.standaloneQuery,
        topK: config.ragTopK,
        scoreThreshold: config.ragScoreThreshold,
        latencyMs: 0,
        chunks: [],
      },
      generation: {
        provider: route.provider ?? 'guardrail',
        model: route.model ?? config.routerModel,
        fallbackUsed: Boolean(route.fallbackUsed),
        temperature: 0,
        empathyMode: false,
        latencyMs: 0,
        systemPrompt: '',
        historyTurnsCount: recentHistory.length,
        outputLeaked: false,
        followUps: recoveryFollowUpsMeta.followUps,
      },
      steps,
    });
    return { conversationId, userMessage, assistantMessage };
  }

  // Sentiment Auto-Escalation: frustrated tone automatically creates/upgrades a high-priority ticket
  const isFrustrated =
    route.sentiment === 'frustrated' ||
    route.sentiment === 'urgent_angry' ||
    route.frustrationScore >= 0.7;

  let escalatedTicketId: string | null = null;
  if (isFrustrated) {
    const escStartedAt = Date.now();
    const subjectBase =
      messageText.length > 72 ? `${messageText.slice(0, 69)}...` : messageText;
    const { ticket } = await autoEscalateFrustratedConversation(org._id, {
      conversationId,
      userId: options.authReq.user?.id ?? null,
      guestSessionId: options.authReq.user ? null : options.authReq.guestSessionId ?? null,
      subject: `Priority Support: ${subjectBase}`,
      reason:
        route.escalationSummary ||
        route.reason ||
        'Customer expressed frustration during chat.',
      sentiment: route.sentiment,
      frustrationScore: route.frustrationScore,
      aiSummary: route.escalationSummary || messageText.slice(0, 300),
    });
    escalatedTicketId = String(ticket._id);

    options.emit('auto_escalated', {
      ticketId: escalatedTicketId,
      priority: ticket.priority,
      subject: ticket.subject,
      sentiment: route.sentiment,
    });
    steps.push({
      name: 'auto_escalation',
      latencyMs: Date.now() - escStartedAt,
      status: 'ok',
      detail: `ticket=${escalatedTicketId}, priority=${ticket.priority}`,
    });
  }

  // Layer 3: RAG Retrieval (skip vector lookup for simple greetings)
  let citations: ICitation[] = [];
  let ragMode: 'qdrant' | 'mongo_text' | 'none' | 'skipped' = 'skipped';
  let ragLatencyMs = 0;
  let ragTraceChunks: ITraceRagChunk[] = [];
  let systemPrompt = isFrustrated
    ? `${buildGreetingPrompt(org)}\n\nNote: The customer sounds frustrated. Acknowledge their frustration empathetically and keep your tone calm and helpful.`
    : buildGreetingPrompt(org);
  let suggestEscalation = route.intent === 'ESCALATE_HUMAN' && !isFrustrated;

  if (route.intent === 'IN_SCOPE' || route.intent === 'ESCALATE_HUMAN') {
    const retrieval = await retrieveContext(
      org,
      route.standaloneQuery,
      config.ragTopK,
      config.ragScoreThreshold,
    );
    ragMode = retrieval.mode;
    ragLatencyMs = retrieval.latencyMs;
    ragTraceChunks = retrieval.chunks.map((c) => ({
      docId: c.docId,
      title: c.title,
      category: c.category,
      sourceUrl: c.sourceUrl,
      score: c.score,
      chunkIndex: c.chunkIndex ?? null,
      textPreview: c.text.slice(0, 650),
    }));
    citations = retrieval.chunks.map(({ docId, title, category, sourceUrl, score }) => ({
      docId,
      title,
      category,
      sourceUrl,
      score,
    }));
    systemPrompt = buildGroundedSystemPrompt(
      org,
      retrieval.chunks,
      config.customSystemAddendum,
      isFrustrated,
    );

    if (retrieval.chunks.length === 0 && !isFrustrated) {
      suggestEscalation = true;
    }

    steps.push({
      name: 'rag_retrieval',
      provider: ragMode,
      latencyMs: ragLatencyMs,
      status: ragMode === 'mongo_text' ? 'fallback' : 'ok',
      detail: `${retrieval.chunks.length} chunks (${ragMode})`,
    });
  } else {
    steps.push({
      name: 'rag_retrieval',
      latencyMs: 0,
      status: 'skipped',
      detail: 'Skipped for general greeting',
    });
  }

  if (citations.length > 0) {
    options.emit('sources', { citations });
  }
  if (suggestEscalation) {
    options.emit('escalate_suggested', {
      reason:
        route.intent === 'ESCALATE_HUMAN'
          ? 'You requested to speak with a human specialist.'
          : 'This specific detail may require a support specialist.',
    });
  }

  // Stream LLM completion (Groq primary -> OpenRouter fallback)
  let rawContent = '';
  let finalProvider = 'groq';
  let finalModel = config.primaryModel;
  let fallbackUsed = false;
  let metaEmitted = false;
  let genUsage: TokenUsage | undefined;
  const genStartedAt = Date.now();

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
    } else if (chunk.type === 'done' && chunk.promptTokens !== undefined) {
      const completionTokens = chunk.completionTokens ?? 0;
      genUsage = {
        promptTokens: chunk.promptTokens,
        completionTokens,
        totalTokens: chunk.promptTokens + completionTokens,
        estimated: Boolean(chunk.usageEstimated),
      };
    }
  }

  const genLatencyMs = Date.now() - genStartedAt;
  turnUsages.push(genUsage);
  steps.push({
    name: 'llm_generation',
    provider: finalProvider,
    model: finalModel,
    latencyMs: genLatencyMs,
    promptTokens: genUsage?.promptTokens,
    completionTokens: genUsage?.completionTokens,
    totalTokens: genUsage?.totalTokens,
    status: fallbackUsed ? 'fallback' : 'ok',
    detail: `temp=${config.temperature}${isFrustrated ? ', empathy=on' : ''}`,
  });

  // Layer 4: Output Safety & Leak Guard + Smart Follow-Up Chips
  const { sanitized, leaked } = sanitizeOutputText(rawContent.trim() || 'How can I assist you today?', org);
  const followUpMeta = await generateFollowUpChipsDetailed({
    intent: route.intent,
    userMessage: messageText,
    assistantReply: sanitized,
    citationTitles: citations.map((c) => c.title),
    config,
    org,
  });
  const followUps = followUpMeta.followUps;
  turnUsages.push(followUpMeta.usage);
  steps.push({
    name: 'followup_chips',
    provider: followUpMeta.provider,
    model: followUpMeta.model,
    latencyMs: followUpMeta.latencyMs,
    promptTokens: followUpMeta.usage?.promptTokens,
    completionTokens: followUpMeta.usage?.completionTokens,
    totalTokens: followUpMeta.usage?.totalTokens,
    status: followUpMeta.fallbackUsed ? 'fallback' : 'ok',
    detail: `${followUps.length} chips`,
  });

  const assistantMessage = await MessageModel.create({
    orgId: org._id,
    conversationId: conv._id,
    role: 'assistant',
    content: sanitized,
    citations,
    followUps,
    sentimentMeta,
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

  await saveLlmTraceSafe({
      orgId: org._id,
    conversationId: conv._id,
    userMessageId: userMessage._id,
    assistantMessageId: assistantMessage._id,
    userMessage: messageText,
    assistantResponse: sanitized,
    status: 'completed',
    totalLatencyMs: Date.now() - startedAt,
    usages: turnUsages,
    routing: {
      guardBlocked: false,
      guardReason: '',
      guardScore: inputCheck.guardScore ?? null,
      guardLatencyMs: inputCheck.latencyMs ?? 0,
      intent: route.intent,
      standaloneQuery: route.standaloneQuery,
      routerReason: route.reason,
      routerLatencyMs: route.latencyMs ?? 0,
      routerProvider: route.provider ?? 'groq',
      routerModel: route.model ?? config.routerModel,
      sentiment: route.sentiment,
      frustrationScore: route.frustrationScore,
      autoEscalated: isFrustrated,
      escalatedTicketId,
    },
    rag: {
      mode: ragMode,
      queryUsed: route.standaloneQuery,
      topK: config.ragTopK,
      scoreThreshold: config.ragScoreThreshold,
      latencyMs: ragLatencyMs,
      chunks: ragTraceChunks,
    },
    generation: {
      provider: finalProvider,
      model: finalModel,
      fallbackUsed,
      temperature: config.temperature,
      empathyMode: isFrustrated,
      latencyMs: genLatencyMs,
      systemPrompt,
      historyTurnsCount: Math.min(recentHistory.length, 6),
      outputLeaked: leaked,
      followUps,
    },
    steps,
  });

  if (followUps.length > 0) {
    options.emit('followups', { followUps });
  }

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
    { orgId: params.conv.orgId, _id: params.conv._id },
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

  await AnalyticsEventModel.insertMany(events.map((event) => ({ ...event, orgId: params.conv.orgId })));
}

export async function listUserConversations(orgId: IOrganization['_id'], authReq: RequestWithAuth, page = 1, limit = 25) {
  const filter = { orgId, ...buildOwnerFilter(authReq) };
  const skip = (page - 1) * limit;

  const [items, total] = await Promise.all([
    ConversationModel.find(filter).sort({ lastMessageAt: -1 }).skip(skip).limit(limit).lean(),
    ConversationModel.countDocuments(filter),
  ]);

  return { items, total, page, limit };
}

export async function getConversationWithMessages(orgId: IOrganization['_id'], authReq: RequestWithAuth, conversationId: string) {
  const filter = { orgId, _id: conversationId, ...buildOwnerFilter(authReq) };
  const conversation = await ConversationModel.findOne(filter).lean();
  if (!conversation) {
    throw new AppError(404, 'CONVERSATION_NOT_FOUND', 'Conversation not found');
  }

  const messages = await MessageModel.find({ orgId, conversationId: conversation._id })
    .sort({ createdAt: 1 })
    .lean();

  return { conversation, messages };
}

export async function deleteConversation(orgId: IOrganization['_id'], authReq: RequestWithAuth, conversationId: string) {
  const filter = { orgId, _id: conversationId, ...buildOwnerFilter(authReq) };
  const conversation = await ConversationModel.findOneAndDelete(filter);
  if (!conversation) {
    throw new AppError(404, 'CONVERSATION_NOT_FOUND', 'Conversation not found');
  }

  await MessageModel.deleteMany({ orgId, conversationId: conversation._id });
  return { deleted: true };
}

export async function setMessageFeedback(
  orgId: IOrganization['_id'],
  authReq: RequestWithAuth,
  messageId: string,
  feedback: 'up' | 'down' | null,
) {
  const msg = await MessageModel.findOne({ orgId, _id: messageId });
  if (!msg) {
    throw new AppError(404, 'MESSAGE_NOT_FOUND', 'Message not found');
  }

  const conv = await ConversationModel.findOne({
    orgId,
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
      orgId,
      eventType: 'feedback',
      metadata: { messageId: String(msg._id), feedback },
    });
  }

  return msg;
}
