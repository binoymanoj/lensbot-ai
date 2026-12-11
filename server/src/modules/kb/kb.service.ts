import { PDFParse } from 'pdf-parse';
import { KnowledgeDocumentModel, type KbCategory } from '../../models/KnowledgeDocument.model.js';
import { sha256 } from '../../utils/crypto.js';
import { AppError } from '../../utils/errors.js';
import { normalizeTextInput } from '../../utils/sanitize.js';
import { deleteDocumentFromQdrant, indexDocumentInQdrant } from '../ai/rag.service.js';
import type { IOrganization } from '../../models/Organization.model.js';
import { env } from '../../config/env.js';

export async function extractTextFromUploadedFile(file: Express.Multer.File): Promise<string> {
  const name = file.originalname.toLowerCase();
  if (name.endsWith('.pdf') || file.mimetype === 'application/pdf') {
    const parser = new PDFParse({ data: file.buffer });
    try {
      const result = await parser.getText();
      return normalizeTextInput(result.text);
    } finally {
      await parser.destroy();
    }
  }

  return normalizeTextInput(file.buffer.toString('utf8'));
}

export async function listKbDocuments(org: IOrganization) {
  return KnowledgeDocumentModel.find({ orgId: org._id }).sort({ updatedAt: -1 }).lean();
}

export async function createKbDocument(org: IOrganization, input: {
  title: string;
  category: KbCategory;
  sourceUrl?: string;
  content: string;
  createdBy?: string | null;
}) {
  const cleanContent = normalizeTextInput(input.content);
  const contentHash = sha256(cleanContent);

  const count = await KnowledgeDocumentModel.countDocuments({ orgId: org._id });
  if (count >= env.MAX_KB_DOCS_PER_ORG) {
    throw new AppError(409, 'KB_LIMIT_REACHED', `An organization can hold at most ${env.MAX_KB_DOCS_PER_ORG} documents`);
  }

  const doc = await KnowledgeDocumentModel.create({
    orgId: org._id,
    title: input.title.trim(),
    category: input.category,
    sourceUrl: input.sourceUrl?.trim() || org.docsUrl,
    content: cleanContent,
    contentHash,
    status: 'pending',
    createdBy: input.createdBy ?? null,
  });

  // Re-check after inserting: parallel uploads can all pass the count above.
  const position = await KnowledgeDocumentModel.countDocuments({ orgId: org._id, _id: { $lte: doc._id } });
  if (position > env.MAX_KB_DOCS_PER_ORG) {
    await KnowledgeDocumentModel.deleteOne({ orgId: org._id, _id: doc._id });
    throw new AppError(409, 'KB_LIMIT_REACHED', `An organization can hold at most ${env.MAX_KB_DOCS_PER_ORG} documents`);
  }

  try {
    const idx = await indexDocumentInQdrant(doc);
    doc.chunkCount = idx.chunkCount;
    doc.embeddingModel = idx.embeddingModel;
    doc.status = idx.indexedInQdrant ? 'indexed' : 'pending';
    doc.errorMessage = idx.indexedInQdrant
      ? ''
      : 'Stored in MongoDB text index; Qdrant indexing pending embedding token/service.';
    await doc.save();
  } catch (err) {
    doc.status = 'failed';
    doc.errorMessage = err instanceof Error ? err.message : 'Indexing failed';
    await doc.save();
  }

  return doc;
}

export async function updateKbDocument(
  org: IOrganization,
  id: string,
  updates: {
    title?: string;
    category?: KbCategory;
    sourceUrl?: string;
    content?: string;
  },
) {
  const doc = await KnowledgeDocumentModel.findOne({ _id: id, orgId: org._id });
  if (!doc) {
    throw new AppError(404, 'KB_NOT_FOUND', 'Knowledge base document not found');
  }

  const nextContent = updates.content ? normalizeTextInput(updates.content) : doc.content;
  const nextHash = sha256(nextContent);
  const needsReindex =
    nextHash !== doc.contentHash ||
    (updates.title && updates.title !== doc.title) ||
    (updates.category && updates.category !== doc.category) ||
    doc.status !== 'indexed';

  if (updates.title !== undefined) doc.title = updates.title.trim();
  if (updates.category !== undefined) doc.category = updates.category;
  if (updates.sourceUrl !== undefined) doc.sourceUrl = updates.sourceUrl.trim() || org.docsUrl;
  doc.content = nextContent;
  doc.contentHash = nextHash;

  if (needsReindex) {
    try {
      const idx = await indexDocumentInQdrant(doc);
      doc.chunkCount = idx.chunkCount;
      doc.embeddingModel = idx.embeddingModel;
      doc.status = idx.indexedInQdrant ? 'indexed' : 'pending';
      doc.errorMessage = idx.indexedInQdrant ? '' : 'Qdrant indexing pending embedding API key.';
    } catch (err) {
      doc.status = 'failed';
      doc.errorMessage = err instanceof Error ? err.message : 'Re-indexing failed';
    }
  }

  await doc.save();
  return doc;
}

export async function deleteKbDocument(org: IOrganization, id: string) {
  const doc = await KnowledgeDocumentModel.findOneAndDelete({ _id: id, orgId: org._id });
  if (!doc) {
    throw new AppError(404, 'KB_NOT_FOUND', 'Knowledge base document not found');
  }
  await deleteDocumentFromQdrant(String(org._id), String(doc._id));
  return { deleted: true };
}

export async function reindexAllKbDocuments(org: IOrganization) {
  const docs = await KnowledgeDocumentModel.find({ orgId: org._id });
  let indexedCount = 0;
  let failedCount = 0;

  for (const doc of docs) {
    try {
      const idx = await indexDocumentInQdrant(doc);
      doc.chunkCount = idx.chunkCount;
      doc.embeddingModel = idx.embeddingModel;
      doc.status = idx.indexedInQdrant ? 'indexed' : 'pending';
      doc.errorMessage = idx.indexedInQdrant ? '' : 'Embedding service unavailable';
      await doc.save();
      if (idx.indexedInQdrant) indexedCount += 1;
    } catch (err) {
      failedCount += 1;
      doc.status = 'failed';
      doc.errorMessage = err instanceof Error ? err.message : 'Re-indexing failed';
      await doc.save();
    }
  }

  return { total: docs.length, indexedCount, failedCount };
}
