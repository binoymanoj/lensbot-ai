export type UserRole = 'customer' | 'agent' | 'admin';

export interface UserDto {
  id: string;
  name: string;
  email: string;
  role: UserRole;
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
  | 'ai_tech'
  | 'ai_research'
  | 'marketing_growth'
  | 'creative_studio'
  | 'education'
  | 'clinics_healthcare'
  | 'geo_seo'
  | 'careers'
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
  indexedKbDocs: number;
  totalKbDocs: number;
  chats30d: number;
  fallbacks30d: number;
  guardrailBlocks30d: number;
  fallbackRatePct: number;
  guardrailBlockRatePct: number;
  thumbsUp: number;
  thumbsDown: number;
}
