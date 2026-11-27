import { PDFParse } from 'pdf-parse';
import { KnowledgeDocumentModel, type KbCategory } from '../../models/KnowledgeDocument.model.js';
import { sha256 } from '../../utils/crypto.js';
import { AppError } from '../../utils/errors.js';
import { normalizeTextInput } from '../../utils/sanitize.js';
import { deleteDocumentFromQdrant, indexDocumentInQdrant } from '../ai/rag.service.js';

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

export async function listKbDocuments() {
  return KnowledgeDocumentModel.find().sort({ updatedAt: -1 }).lean();
}

export async function createKbDocument(input: {
  title: string;
  category: KbCategory;
  sourceUrl?: string;
  content: string;
  createdBy?: string | null;
}) {
  const cleanContent = normalizeTextInput(input.content);
  const contentHash = sha256(cleanContent);

  const doc = await KnowledgeDocumentModel.create({
    title: input.title.trim(),
    category: input.category,
    sourceUrl: input.sourceUrl?.trim() || 'https://virallens.com',
    content: cleanContent,
    contentHash,
    status: 'pending',
    createdBy: input.createdBy ?? null,
  });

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
  id: string,
  updates: {
    title?: string;
    category?: KbCategory;
    sourceUrl?: string;
    content?: string;
  },
) {
  const doc = await KnowledgeDocumentModel.findById(id);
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
  if (updates.sourceUrl !== undefined) doc.sourceUrl = updates.sourceUrl.trim() || 'https://virallens.com';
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

export async function deleteKbDocument(id: string) {
  const doc = await KnowledgeDocumentModel.findByIdAndDelete(id);
  if (!doc) {
    throw new AppError(404, 'KB_NOT_FOUND', 'Knowledge base document not found');
  }
  await deleteDocumentFromQdrant(String(doc._id));
  return { deleted: true };
}

export async function reindexAllKbDocuments() {
  const docs = await KnowledgeDocumentModel.find();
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
