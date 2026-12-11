import mongoose, { Schema, type Document, type Types } from 'mongoose';
import { orgScope } from './orgScope.js';

export type MessageRole = 'user' | 'assistant' | 'agent' | 'system';

export type SentimentLabel =
  | 'positive'
  | 'neutral'
  | 'confused'
  | 'frustrated'
  | 'urgent_angry';

export interface ICitation {
  docId: string;
  title: string;
  category: string;
  sourceUrl?: string;
  score: number;
}

export interface IGuardrailMeta {
  blocked: boolean;
  layer: 'none' | 'input_guard' | 'scope_router' | 'output_guard';
  category: string;
}

export interface IAiMeta {
  provider: string;
  model: string;
  fallbackUsed: boolean;
  latencyMs: number;
  promptTokens?: number;
  completionTokens?: number;
}

export interface ISentimentMeta {
  label: SentimentLabel;
  frustrationScore: number;
}

export interface IMessage extends Document {
  orgId: Types.ObjectId;
  conversationId: Types.ObjectId;
  role: MessageRole;
  content: string;
  citations: ICitation[];
  followUps: string[];
  sentimentMeta?: ISentimentMeta;
  guardrailMeta: IGuardrailMeta;
  aiMeta?: IAiMeta;
  feedback: 'up' | 'down' | null;
  createdAt: Date;
  updatedAt: Date;
}

const citationSchema = new Schema<ICitation>(
  {
    docId: { type: String, required: true },
    title: { type: String, required: true },
    category: { type: String, required: true },
    sourceUrl: { type: String, default: '' },
    score: { type: Number, required: true },
  },
  { _id: false },
);

const messageSchema = new Schema<IMessage>(
  {
    conversationId: { type: Schema.Types.ObjectId, ref: 'Conversation', required: true },
    role: { type: String, enum: ['user', 'assistant', 'agent', 'system'], required: true },
    content: { type: String, required: true },
    citations: { type: [citationSchema], default: [] },
    followUps: { type: [String], default: [] },
    sentimentMeta: {
      type: {
        label: {
          type: String,
          enum: ['positive', 'neutral', 'confused', 'frustrated', 'urgent_angry'],
          default: 'neutral',
        },
        frustrationScore: { type: Number, default: 0, min: 0, max: 1 },
      },
      default: undefined,
      _id: false,
    },
    guardrailMeta: {
      type: {
        blocked: { type: Boolean, default: false },
        layer: {
          type: String,
          enum: ['none', 'input_guard', 'scope_router', 'output_guard'],
          default: 'none',
        },
        category: { type: String, default: 'ok' },
      },
      default: { blocked: false, layer: 'none', category: 'ok' },
      _id: false,
    },
    aiMeta: {
      type: {
        provider: { type: String, default: '' },
        model: { type: String, default: '' },
        fallbackUsed: { type: Boolean, default: false },
        latencyMs: { type: Number, default: 0 },
        promptTokens: { type: Number },
        completionTokens: { type: Number },
      },
      default: undefined,
      _id: false,
    },
    feedback: { type: String, enum: ['up', 'down', null], default: null },
  },
  { timestamps: true },
);

messageSchema.index({ conversationId: 1, createdAt: 1 });

messageSchema.plugin(orgScope);

export const MessageModel = mongoose.model<IMessage>('Message', messageSchema);
