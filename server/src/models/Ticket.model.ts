import mongoose, { Schema, type Document, type Types } from 'mongoose';

export type TicketStatus = 'open' | 'in_progress' | 'resolved';
export type TicketPriority = 'low' | 'medium' | 'high';

export interface ITicketNote {
  authorId: Types.ObjectId;
  authorName: string;
  message: string;
  createdAt: Date;
}

export interface ITicket extends Document {
  conversationId: Types.ObjectId;
  userId: Types.ObjectId | null;
  guestSessionId: string | null;
  guestEmail: string | null;
  subject: string;
  reason: string;
  status: TicketStatus;
  priority: TicketPriority;
  assignedTo: Types.ObjectId | null;
  agentNotes: ITicketNote[];
  createdAt: Date;
  updatedAt: Date;
}

const ticketNoteSchema = new Schema<ITicketNote>(
  {
    authorId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    authorName: { type: String, required: true },
    message: { type: String, required: true },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: false },
);

const ticketSchema = new Schema<ITicket>(
  {
    conversationId: { type: Schema.Types.ObjectId, ref: 'Conversation', required: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    guestSessionId: { type: String, default: null },
    guestEmail: { type: String, default: null, lowercase: true, trim: true },
    subject: { type: String, required: true, trim: true, maxlength: 180 },
    reason: { type: String, required: true, trim: true, maxlength: 1000 },
    status: { type: String, enum: ['open', 'in_progress', 'resolved'], default: 'open' },
    priority: { type: String, enum: ['low', 'medium', 'high'], default: 'medium' },
    assignedTo: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    agentNotes: { type: [ticketNoteSchema], default: [] },
  },
  { timestamps: true },
);

ticketSchema.index({ status: 1, createdAt: -1 });

export const TicketModel = mongoose.model<ITicket>('Ticket', ticketSchema);
