import type { Request, Response } from 'express';
import type { RequestWithAuth } from '../../middleware/auth.middleware.js';
import { AppError } from '../../utils/errors.js';
import { createKbSchema } from './kb.schema.js';
import {
  createKbDocument,
  deleteKbDocument,
  extractTextFromUploadedFile,
  listKbDocuments,
  reindexAllKbDocuments,
  updateKbDocument,
} from './kb.service.js';
import { orgOf } from '../../middleware/org.middleware.js';

export async function handleListKb(req: Request, res: Response): Promise<void> {
  const documents = await listKbDocuments(orgOf(req));
  res.status(200).json({ documents });
}

export async function handleCreateKb(req: Request, res: Response): Promise<void> {
  const authReq = req as RequestWithAuth;
  let payload = req.body;

  if (req.file) {
    const extracted = await extractTextFromUploadedFile(req.file);
    const parsed = createKbSchema.safeParse({
      title: req.body.title || req.file.originalname.replace(/\.[^.]+$/, ''),
      category: req.body.category || 'company',
      sourceUrl: req.body.sourceUrl || orgOf(req).docsUrl,
      content: extracted,
    });
    if (!parsed.success) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Invalid uploaded document', parsed.error.issues);
    }
    payload = parsed.data;
  }

  const document = await createKbDocument(orgOf(req), {
    ...payload,
    createdBy: authReq.user?.id ?? null,
  });
  res.status(201).json({ document });
}

export async function handleUpdateKb(req: Request, res: Response): Promise<void> {
  const document = await updateKbDocument(orgOf(req), String(req.params.id), req.body);
  res.status(200).json({ document });
}

export async function handleDeleteKb(req: Request, res: Response): Promise<void> {
  const result = await deleteKbDocument(orgOf(req), String(req.params.id));
  res.status(200).json(result);
}

export async function handleReindexKb(req: Request, res: Response): Promise<void> {
  const summary = await reindexAllKbDocuments(orgOf(req));
  res.status(200).json(summary);
}
