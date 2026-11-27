import mongoose, { Schema, type Document, type Types } from 'mongoose';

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

export type KbStatus = 'pending' | 'indexed' | 'failed';

export interface IKnowledgeDocument extends Document {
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
        'ai_tech',
        'ai_research',
        'marketing_growth',
        'creative_studio',
        'education',
        'clinics_healthcare',
        'geo_seo',
        'careers',
        'faq_support',
      ],
      default: 'company',
      index: true,
    },
    sourceUrl: { type: String, default: 'https://virallens.com', trim: true },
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

export const KnowledgeDocumentModel = mongoose.model<IKnowledgeDocument>(
  'KnowledgeDocument',
  knowledgeDocumentSchema,
);
