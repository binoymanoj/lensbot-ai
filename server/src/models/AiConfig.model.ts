import mongoose, { Schema, type Document, type Types } from 'mongoose';

export type GuardrailStrictness = 'strict' | 'balanced';

export interface IAiConfig extends Document {
  singletonKey: string;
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
    singletonKey: { type: String, default: 'default', unique: true },
    primaryModel: { type: String, required: true },
    routerModel: { type: String, required: true },
    guardModel: { type: String, required: true },
    fallbackModel: { type: String, required: true },
    secondaryFallbackModel: { type: String, required: true },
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
