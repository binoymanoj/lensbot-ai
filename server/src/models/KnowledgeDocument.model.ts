import mongoose, { Schema, type Document, type Types } from 'mongoose';
import { orgScope } from './orgScope.js';

export type KbCategory =
  | 'company'
  | 'product'
  | 'getting_started'
  | 'troubleshooting'
  | 'billing_plans'
  | 'accounts'
  | 'security'
  | 'faq_support';

export type KbStatus = 'pending' | 'indexed' | 'failed';

export interface IKnowledgeDocument extends Document {
  orgId: Types.ObjectId;
  title: string;
  category: KbCategory;
  sourceUrl: string;
  content: string;
  contentHash: string;
  chunkCount: number;
  status: KbStatus;
  errorMessage: string;
  embeddingModel: string;
  createdBy: Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

const knowledgeDocumentSchema = new Schema<IKnowledgeDocument>(
  {
    title: { type: String, required: true, trim: true, maxlength: 180 },
    category: {
      type: String,
      enum: [
        'company',
        'product',
        'getting_started',
        'troubleshooting',
        'billing_plans',
        'accounts',
        'security',
        'faq_support',
      ],
      default: 'company',
      index: true,
    },
    sourceUrl: { type: String, default: '', trim: true },
    content: { type: String, required: true },
    contentHash: { type: String, required: true, index: true },
    chunkCount: { type: Number, default: 0 },
    status: { type: String, enum: ['pending', 'indexed', 'failed'], default: 'pending', index: true },
    errorMessage: { type: String, default: '' },
    embeddingModel: { type: String, default: '' },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true },
);

knowledgeDocumentSchema.index({ title: 'text', content: 'text' });

knowledgeDocumentSchema.plugin(orgScope);

export const KnowledgeDocumentModel = mongoose.model<IKnowledgeDocument>(
  'KnowledgeDocument',
  knowledgeDocumentSchema,
);
