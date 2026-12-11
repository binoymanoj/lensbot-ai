import mongoose, { Schema, type Document, type Types } from 'mongoose';

export type GuardrailStrictness = 'strict' | 'balanced';

export interface IAiConfig extends Document {
  orgId: Types.ObjectId;
  primaryModel: string;
  routerModel: string;
  guardModel: string;
  fallbackModel: string;
  secondaryFallbackModel: string;
  temperature: number;
  ragTopK: number;
  ragScoreThreshold: number;
  guardrailStrictness: GuardrailStrictness;
  customSystemAddendum: string;
  updatedBy: Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

const aiConfigSchema = new Schema<IAiConfig>(
  {
    orgId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, unique: true },
    primaryModel: { type: String },
    routerModel: { type: String },
    guardModel: { type: String },
    fallbackModel: { type: String },
    secondaryFallbackModel: { type: String },
    temperature: { type: Number, default: 0.2, min: 0, max: 1.5 },
    ragTopK: { type: Number, default: 5, min: 1, max: 20 },
    ragScoreThreshold: { type: Number, default: 0.45, min: 0, max: 1 },
    guardrailStrictness: { type: String, enum: ['strict', 'balanced'], default: 'strict' },
    customSystemAddendum: { type: String, default: '', maxlength: 1500 },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true },
);

export const AiConfigModel = mongoose.model<IAiConfig>('AiConfig', aiConfigSchema);
