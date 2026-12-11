import mongoose, { Schema, type Document, type Types } from 'mongoose';
import { orgScope } from './orgScope.js';

export type TraceStatus = 'completed' | 'blocked_guardrail' | 'out_of_scope' | 'error';

export type TraceSpanName =
  | 'input_guard'
  | 'scope_sentiment_router'
  | 'rag_retrieval'
  | 'llm_generation'
  | 'auto_escalation'
  | 'followup_chips';

export interface ITraceSpan {
  name: TraceSpanName;
  provider?: string;
  model?: string;
  latencyMs: number;
  promptTokens?: number;
  completionTokens?: number;
  totalTokens?: number;
  status: 'ok' | 'blocked' | 'fallback' | 'skipped';
  detail?: string;
}

export interface ITraceRagChunk {
  docId: string;
  title: string;
  category: string;
  sourceUrl?: string;
  score: number;
  chunkIndex?: number | null;
  textPreview: string;
}

export interface ILlmTrace extends Document {
  orgId: Types.ObjectId;
  conversationId: mongoose.Types.ObjectId;
  userMessageId?: mongoose.Types.ObjectId | null;
  assistantMessageId?: mongoose.Types.ObjectId | null;
  userMessage: string;
  assistantResponse: string;
  status: TraceStatus;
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
  createdAt: Date;
}

const traceSpanSchema = new Schema<ITraceSpan>(
  {
    name: {
      type: String,
      enum: [
        'input_guard',
        'scope_sentiment_router',
        'rag_retrieval',
        'llm_generation',
        'auto_escalation',
        'followup_chips',
      ],
      required: true,
    },
    provider: { type: String },
    model: { type: String },
    latencyMs: { type: Number, required: true },
    promptTokens: { type: Number },
    completionTokens: { type: Number },
    totalTokens: { type: Number },
    status: {
      type: String,
      enum: ['ok', 'blocked', 'fallback', 'skipped'],
      required: true,
    },
    detail: { type: String },
  },
  { _id: false },
);

const traceRagChunkSchema = new Schema<ITraceRagChunk>(
  {
    docId: { type: String, required: true },
    title: { type: String, required: true },
    category: { type: String, required: true },
    sourceUrl: { type: String },
    score: { type: Number, required: true },
    chunkIndex: { type: Number, default: null },
    textPreview: { type: String, required: true },
  },
  { _id: false },
);

const llmTraceSchema = new Schema<ILlmTrace>(
  {
    conversationId: {
      type: Schema.Types.ObjectId,
      ref: 'Conversation',
      required: true,
      index: true,
    },
    userMessageId: { type: Schema.Types.ObjectId, ref: 'Message', default: null },
    assistantMessageId: { type: Schema.Types.ObjectId, ref: 'Message', default: null },
    userMessage: { type: String, required: true },
    assistantResponse: { type: String, required: true },
    status: {
      type: String,
      enum: ['completed', 'blocked_guardrail', 'out_of_scope', 'error'],
      required: true,
      index: true,
    },
    totalLatencyMs: { type: Number, required: true },
    tokenUsage: {
      promptTokens: { type: Number, default: 0 },
      completionTokens: { type: Number, default: 0 },
      totalTokens: { type: Number, default: 0 },
      estimated: { type: Boolean, default: false },
    },
    routing: {
      guardBlocked: { type: Boolean, default: false },
      guardReason: { type: String, default: '' },
      guardScore: { type: Number, default: null },
      guardLatencyMs: { type: Number, default: 0 },
      intent: { type: String, default: '' },
      standaloneQuery: { type: String, default: '' },
      routerReason: { type: String, default: '' },
      routerLatencyMs: { type: Number, default: 0 },
      routerProvider: { type: String, default: '' },
      routerModel: { type: String, default: '' },
      sentiment: { type: String, default: 'neutral' },
      frustrationScore: { type: Number, default: 0 },
      autoEscalated: { type: Boolean, default: false },
      escalatedTicketId: { type: String, default: null },
    },
    rag: {
      mode: {
        type: String,
        enum: ['qdrant', 'mongo_text', 'none', 'skipped'],
        default: 'skipped',
      },
      queryUsed: { type: String, default: '' },
      topK: { type: Number, default: 0 },
      scoreThreshold: { type: Number, default: 0 },
      latencyMs: { type: Number, default: 0 },
      matchedCount: { type: Number, default: 0 },
      chunks: { type: [traceRagChunkSchema], default: [] },
    },
    generation: {
      provider: { type: String, default: '' },
      model: { type: String, default: '' },
      fallbackUsed: { type: Boolean, default: false },
      temperature: { type: Number, default: 0 },
      empathyMode: { type: Boolean, default: false },
      latencyMs: { type: Number, default: 0 },
      systemPrompt: { type: String, default: '' },
      historyTurnsCount: { type: Number, default: 0 },
      outputLeaked: { type: Boolean, default: false },
      followUps: { type: [String], default: [] },
    },
    steps: { type: [traceSpanSchema], default: [] },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

llmTraceSchema.index({ createdAt: -1 });
llmTraceSchema.index({ createdAt: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 60 });
llmTraceSchema.index({ 'routing.frustrationScore': 1, createdAt: -1 });

llmTraceSchema.plugin(orgScope);

export const LlmTraceModel = mongoose.model<ILlmTrace>('LlmTrace', llmTraceSchema);
