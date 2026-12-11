import type { Request, Response } from 'express';
import type { RequestWithAuth } from '../../middleware/auth.middleware.js';
import { orgOf } from '../../middleware/org.middleware.js';
import { AppError } from '../../utils/errors.js';
import {
  deleteConversation,
  getConversationWithMessages,
  listUserConversations,
  processChatMessage,
  setMessageFeedback,
} from './chat.service.js';

function writeSseEvent(res: Response, event: string, data: Record<string, unknown>): void {
  res.write(`event: ${event}\n`);
  res.write(`data: ${JSON.stringify(data)}\n\n`);
}

export async function handleSendChat(req: Request, res: Response): Promise<void> {
  const authReq = req as RequestWithAuth;
  const { conversationId, message, stream } = req.body as {
    conversationId?: string;
    message: string;
    stream: boolean;
  };

  if (!stream) {
    const events: Array<{ event: string; data: Record<string, unknown> }> = [];
    const result = await processChatMessage({
      org: orgOf(req),
      authReq,
      conversationId,
      rawMessage: message,
      emit: (event, data) => events.push({ event, data }),
    });
    res.status(200).json({
      conversationId: result.conversationId,
      userMessage: result.userMessage,
      assistantMessage: result.assistantMessage,
    });
    return;
  }

  res.status(200);
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  const abortController = new AbortController();
  req.on('close', () => {
    abortController.abort();
  });

  try {
    await processChatMessage({
      org: orgOf(req),
      authReq,
      conversationId,
      rawMessage: message,
      signal: abortController.signal,
      emit: (event, data) => {
        if (!res.writableEnded) {
          writeSseEvent(res, event, data);
        }
      },
    });
  } catch (err) {
    if (!abortController.signal.aborted && !res.writableEnded) {
      const code = err instanceof AppError ? err.code : 'STREAM_ERROR';
      const msg = err instanceof Error ? err.message : 'Failed to generate response';
      writeSseEvent(res, 'error', { code, message: msg });
    }
  } finally {
    if (!res.writableEnded) {
      res.end();
    }
  }
}

export async function handleListHistory(req: Request, res: Response): Promise<void> {
  const authReq = req as RequestWithAuth;
  const page = Math.max(1, Number(req.query.page ?? 1) || 1);
  const limit = Math.min(50, Math.max(1, Number(req.query.limit ?? 25) || 25));
  const data = await listUserConversations(orgOf(req)._id, authReq, page, limit);
  res.status(200).json(data);
}

export async function handleGetConversation(req: Request, res: Response): Promise<void> {
  const authReq = req as RequestWithAuth;
  const data = await getConversationWithMessages(orgOf(req)._id, authReq, String(req.params.id));
  res.status(200).json(data);
}

export async function handleDeleteConversation(req: Request, res: Response): Promise<void> {
  const authReq = req as RequestWithAuth;
  const data = await deleteConversation(orgOf(req)._id, authReq, String(req.params.id));
  res.status(200).json(data);
}

export async function handleFeedback(req: Request, res: Response): Promise<void> {
  const authReq = req as RequestWithAuth;
  const updated = await setMessageFeedback(orgOf(req)._id, authReq, String(req.params.id), req.body.feedback);
  res.status(200).json({ message: updated });
}
