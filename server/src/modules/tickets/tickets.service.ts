import type { RequestWithAuth } from '../../middleware/auth.middleware.js';
import { AnalyticsEventModel } from '../../models/AnalyticsEvent.model.js';
import { ConversationModel } from '../../models/Conversation.model.js';
import { MessageModel } from '../../models/Message.model.js';
import { TicketModel, type TicketPriority, type TicketStatus } from '../../models/Ticket.model.js';
import { UserModel } from '../../models/User.model.js';
import { AppError } from '../../utils/errors.js';

export async function escalateConversationToTicket(
  authReq: RequestWithAuth,
  input: {
    conversationId: string;
    subject: string;
    reason: string;
    priority: TicketPriority;
    guestEmail?: string;
  },
) {
  const ownerFilter = authReq.user
    ? { userId: authReq.user.id }
    : { guestSessionId: authReq.guestSessionId! };

  const conv = await ConversationModel.findOne({ _id: input.conversationId, ...ownerFilter });
  if (!conv) {
    throw new AppError(404, 'CONVERSATION_NOT_FOUND', 'Conversation not found');
  }

  const existingOpen = await TicketModel.findOne({
    conversationId: conv._id,
    status: { $in: ['open', 'in_progress'] },
  });
  if (existingOpen) {
    return existingOpen;
  }

  const ticket = await TicketModel.create({
    conversationId: conv._id,
    userId: authReq.user?.id ?? null,
    guestSessionId: authReq.user ? null : authReq.guestSessionId ?? null,
    guestEmail: input.guestEmail ?? null,
    subject: input.subject,
    reason: input.reason,
    priority: input.priority,
    status: 'open',
  });

  conv.status = 'escalated';
  await conv.save();

  await AnalyticsEventModel.create({
    eventType: 'escalation',
    metadata: { ticketId: String(ticket._id), priority: input.priority },
  });

  return ticket;
}

export async function listMyTickets(userId: string) {
  return TicketModel.find({ userId }).sort({ createdAt: -1 }).lean();
}

export async function listAllTicketsAdmin(statusFilter?: TicketStatus) {
  const filter = statusFilter ? { status: statusFilter } : {};
  return TicketModel.find(filter)
    .populate('userId', 'name email')
    .populate('assignedTo', 'name email')
    .sort({ createdAt: -1 })
    .lean();
}

export async function getAdminTicketDetail(ticketId: string) {
  const ticket = await TicketModel.findById(ticketId)
    .populate('userId', 'name email')
    .populate('assignedTo', 'name email')
    .lean();

  if (!ticket) {
    throw new AppError(404, 'TICKET_NOT_FOUND', 'Ticket not found');
  }

  const messages = await MessageModel.find({ conversationId: ticket.conversationId })
    .sort({ createdAt: 1 })
    .lean();

  return { ticket, messages };
}

export async function replyToTicketAsAgent(
  ticketId: string,
  agentUserId: string,
  input: { message: string; status?: TicketStatus },
) {
  const ticket = await TicketModel.findById(ticketId);
  if (!ticket) {
    throw new AppError(404, 'TICKET_NOT_FOUND', 'Ticket not found');
  }

  const agent = await UserModel.findById(agentUserId).lean();
  const authorName = agent?.name ?? 'ViralLens Support Specialist';

  const msg = await MessageModel.create({
    conversationId: ticket.conversationId,
    role: 'agent',
    content: input.message,
  });

  await ConversationModel.updateOne(
    { _id: ticket.conversationId },
    {
      $inc: { messageCount: 1 },
      $set: {
        lastMessageAt: new Date(),
        status: input.status === 'resolved' ? 'closed' : 'escalated',
      },
    },
  );

  ticket.agentNotes.push({
    authorId: agentUserId as unknown as typeof ticket.assignedTo & NonNullable<unknown>,
    authorName,
    message: input.message,
    createdAt: new Date(),
  });
  ticket.assignedTo = agentUserId as unknown as typeof ticket.assignedTo;
  ticket.status = input.status ?? 'in_progress';
  await ticket.save();

  return { ticket, message: msg };
}

export async function updateTicketStatusAdmin(
  ticketId: string,
  agentUserId: string,
  updates: { status: TicketStatus; priority?: TicketPriority },
) {
  const ticket = await TicketModel.findById(ticketId);
  if (!ticket) {
    throw new AppError(404, 'TICKET_NOT_FOUND', 'Ticket not found');
  }

  ticket.status = updates.status;
  if (updates.priority) ticket.priority = updates.priority;
  if (!ticket.assignedTo) {
    ticket.assignedTo = agentUserId as unknown as typeof ticket.assignedTo;
  }
  await ticket.save();

  if (updates.status === 'resolved') {
    await ConversationModel.updateOne(
      { _id: ticket.conversationId },
      { $set: { status: 'closed' } },
    );
  }

  return ticket;
}
