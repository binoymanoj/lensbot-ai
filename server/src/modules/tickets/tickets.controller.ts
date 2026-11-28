import type { Request, Response } from 'express';
import type { RequestWithAuth } from '../../middleware/auth.middleware.js';
import type { TicketStatus } from '../../models/Ticket.model.js';
import {
  escalateConversationToTicket,
  getAdminTicketDetail,
  listAllTicketsAdmin,
  listMyTickets,
  replyToTicketAsAgent,
  updateTicketGuestEmail,
  updateTicketStatusAdmin,
} from './tickets.service.js';

export async function handleEscalate(req: Request, res: Response): Promise<void> {
  const authReq = req as RequestWithAuth;
  const ticket = await escalateConversationToTicket(authReq, req.body);
  res.status(201).json({ ticket });
}

export async function handleUpdateTicketGuestEmail(req: Request, res: Response): Promise<void> {
  const authReq = req as RequestWithAuth;
  const ticket = await updateTicketGuestEmail(
    String(req.params.id),
    authReq,
    req.body.guestEmail,
  );
  res.status(200).json({ ticket });
}

export async function handleListMyTickets(req: Request, res: Response): Promise<void> {
  const userId = (req as RequestWithAuth).user!.id;
  const tickets = await listMyTickets(userId);
  res.status(200).json({ tickets });
}

export async function handleAdminListTickets(req: Request, res: Response): Promise<void> {
  const rawStatus = req.query.status as string | undefined;
  const status =
    rawStatus === 'open' || rawStatus === 'in_progress' || rawStatus === 'resolved'
      ? (rawStatus as TicketStatus)
      : undefined;
  const tickets = await listAllTicketsAdmin(status);
  res.status(200).json({ tickets });
}

export async function handleAdminGetTicketDetail(req: Request, res: Response): Promise<void> {
  const detail = await getAdminTicketDetail(String(req.params.id));
  res.status(200).json(detail);
}

export async function handleAdminReplyTicket(req: Request, res: Response): Promise<void> {
  const agentId = (req as RequestWithAuth).user!.id;
  const result = await replyToTicketAsAgent(String(req.params.id), agentId, req.body);
  res.status(200).json(result);
}

export async function handleAdminUpdateTicketStatus(req: Request, res: Response): Promise<void> {
  const agentId = (req as RequestWithAuth).user!.id;
  const ticket = await updateTicketStatusAdmin(String(req.params.id), agentId, req.body);
  res.status(200).json({ ticket });
}
