import mongoose, { Schema, type Document, type Types } from 'mongoose';
import { orgScope } from './orgScope.js';

export type AnalyticsEventType =
  | 'chat'
  | 'fallback'
  | 'guardrail_block'
  | 'escalation'
  | 'feedback';

export interface IAnalyticsEvent extends Document {
  orgId: Types.ObjectId;
  eventType: AnalyticsEventType;
  metadata: Record<string, unknown>;
  createdAt: Date;
}

const analyticsEventSchema = new Schema<IAnalyticsEvent>(
  {
    eventType: {
      type: String,
      enum: ['chat', 'fallback', 'guardrail_block', 'escalation', 'feedback'],
      required: true,
    },
    metadata: { type: Schema.Types.Mixed, default: {} },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

analyticsEventSchema.index({ eventType: 1, createdAt: -1 });
analyticsEventSchema.index({ createdAt: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 90 });

analyticsEventSchema.plugin(orgScope);

export const AnalyticsEventModel = mongoose.model<IAnalyticsEvent>(
  'AnalyticsEvent',
  analyticsEventSchema,
);
