import mongoose, { Schema, type Document, type Types } from 'mongoose';
import { orgScope } from './orgScope.js';

export type ConversationStatus = 'active' | 'escalated' | 'closed';

export interface IConversation extends Document {
  orgId: Types.ObjectId;
  userId: Types.ObjectId | null;
  guestSessionId: string | null;
  title: string;
  status: ConversationStatus;
  messageCount: number;
  lastMessageAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const conversationSchema = new Schema<IConversation>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    guestSessionId: { type: String, default: null },
    title: { type: String, default: 'New Support Chat', trim: true, maxlength: 140 },
    status: { type: String, enum: ['active', 'escalated', 'closed'], default: 'active' },
    messageCount: { type: Number, default: 0 },
    lastMessageAt: { type: Date, default: Date.now },
  },
  { timestamps: true },
);

conversationSchema.index({ userId: 1, lastMessageAt: -1 });
conversationSchema.index({ guestSessionId: 1, lastMessageAt: -1 });

conversationSchema.plugin(orgScope);

export const ConversationModel = mongoose.model<IConversation>('Conversation', conversationSchema);
