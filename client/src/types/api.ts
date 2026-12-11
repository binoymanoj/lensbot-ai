export type StaffRole = 'owner' | 'admin' | 'agent';

export interface OrganizationSummary {
  slug: string;
  name: string;
  description: string;
}

export interface OrganizationDto extends OrganizationSummary {
  assistantName: string;
  website: string;
  docsUrl: string;
  topics: string[];
  promptStarters: string[];
  greetingChips: string[];
  recoveryChips: string[];
}

export interface MemberDto {
  userId: string;
  name: string;
  email: string;
  role: StaffRole;
}

export interface UserDto {
  id: string;
  name: string;
  email: string;
  canCreateOrgs: boolean;
  authProvider?: 'local' | 'google' | 'both';
  avatarUrl?: string | null;
  createdAt?: string;
}

export interface Citation {
  docId: string;
  title: string;
  category: string;
  sourceUrl?: string;
  score: number;
}

export interface ChatMessage {
  _id: string;
  conversationId: string;
  role: 'user' | 'assistant' | 'agent' | 'system';
  content: string;
  citations?: Citation[];
  followUps?: string[];
  guardrailMeta?: {
    blocked: boolean;
    layer: string;
    category: string;
  };
  aiMeta?: {
    provider: string;
    model: string;
    fallbackUsed: boolean;
    latencyMs: number;
  };
  feedback?: 'up' | 'down' | null;
  createdAt: string;
}

export interface ConversationSummary {
  _id: string;
  title: string;
  status: 'active' | 'escalated' | 'closed';
  messageCount: number;
  lastMessageAt: string;
}

export type KbCategory =
  | 'company'
  | 'product'
  | 'getting_started'
  | 'troubleshooting'
  | 'billing_plans'
  | 'accounts'
  | 'security'
  | 'faq_support';

export interface KnowledgeDocumentDto {
  _id: string;
  title: string;
  category: KbCategory;
  sourceUrl: string;
  content: string;
  chunkCount: number;
  status: 'pending' | 'indexed' | 'failed';
  errorMessage: string;
  embeddingModel: string;
  updatedAt: string;
}

export interface TicketDto {
  _id: string;
  conversationId: string;
  userId?: { _id: string; name: string; email: string } | string | null;
  guestEmail?: string | null;
  subject: string;
  reason: string;
  status: 'open' | 'in_progress' | 'resolved';
  priority: 'low' | 'medium' | 'high';
  autoEscalated?: boolean;
  sentiment?: string;
  frustrationScore?: number;
  aiSummary?: string;
  assignedTo?: { _id: string; name: string; email: string } | string | null;
  agentNotes: Array<{ authorName: string; message: string; createdAt: string }>;
  createdAt: string;
  updatedAt: string;
}

export interface AiConfigDto {
  primaryModel: string;
  routerModel: string;
  guardModel: string;
  fallbackModel: string;
  secondaryFallbackModel: string;
  temperature: number;
  ragTopK: number;
  ragScoreThreshold: number;
  guardrailStrictness: 'strict' | 'balanced';
  customSystemAddendum: string;
}

export interface AnalyticsDto {
  totalConversations: number;
  totalMessages: number;
  openTickets: number;
  autoEscalations30d: number;
  frustratedTurns30d: number;
  indexedKbDocs: number;
  totalKbDocs: number;
  chats30d: number;
  fallbacks30d: number;
  guardrailBlocks30d: number;
  fallbackRatePct: number;
  guardrailBlockRatePct: number;
  thumbsUp: number;
  thumbsDown: number;
  totalTokens30d?: number;
  avgLatencyMs30d?: number;
  tracedTurns30d?: number;
}

export interface TraceSpanDto {
  name:
    | 'input_guard'
    | 'scope_sentiment_router'
    | 'rag_retrieval'
    | 'llm_generation'
    | 'auto_escalation'
    | 'followup_chips';
  provider?: string;
  model?: string;
  latencyMs: number;
  promptTokens?: number;
  completionTokens?: number;
  totalTokens?: number;
  status: 'ok' | 'blocked' | 'fallback' | 'skipped';
  detail?: string;
}

export interface TraceRagChunkDto {
  docId: string;
  title: string;
  category: string;
  sourceUrl?: string;
  score: number;
  chunkIndex?: number | null;
  textPreview?: string;
}

export interface LlmTraceDto {
  _id: string;
  conversationId: string;
  userMessageId?: string | null;
  assistantMessageId?: string | null;
  userMessage: string;
  assistantResponse: string;
  status: 'completed' | 'blocked_guardrail' | 'out_of_scope' | 'error';
  totalLatencyMs: number;
  tokenUsage: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
    estimated: boolean;
  };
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
    matchedCount: number;
    chunks?: TraceRagChunkDto[];
  };
  generation: {
    provider: string;
    model: string;
    fallbackUsed: boolean;
    temperature: number;
    empathyMode: boolean;
    latencyMs: number;
    systemPrompt?: string;
    historyTurnsCount: number;
    outputLeaked: boolean;
    followUps: string[];
  };
  steps: TraceSpanDto[];
  createdAt: string;
}

export interface TracesSummaryDto {
  totalTraces30d: number;
  totalPromptTokens30d: number;
  totalCompletionTokens30d: number;
  totalTokens30d: number;
  avgTokensPerTurn: number;
  avgLatencyMs: number;
  p95LatencyMs: number;
  avgRagLatencyMs: number;
  fallbackCount30d: number;
  blockedCount30d: number;
  autoEscalatedCount30d: number;
}
