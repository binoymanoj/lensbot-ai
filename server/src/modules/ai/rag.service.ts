import { qdrantClient } from '../../config/qdrant.js';
import { env } from '../../config/env.js';
import { KnowledgeDocumentModel, type IKnowledgeDocument } from '../../models/KnowledgeDocument.model.js';
import type { ICitation } from '../../models/Message.model.js';
import { uuidToQdrantPointId } from '../../utils/crypto.js';
import { logger } from '../../utils/logger.js';
import { embedTexts } from './embeddings.service.js';
import type { IOrganization } from '../../models/Organization.model.js';

export interface RetrievedChunk extends ICitation {
  text: string;
  chunkIndex?: number;
}

const CHUNK_CHAR_TARGET = 1600;
const CHUNK_CHAR_OVERLAP = 240;

export function chunkMarkdownDocument(title: string, content: string): string[] {
  const normalized = content.replace(/\r\n/g, '\n').trim();
  if (!normalized) return [];

  const sections = normalized.split(/\n(?=#{1,3}\s+)/);
  const chunks: string[] = [];

  for (const section of sections) {
    const trimmed = section.trim();
    if (!trimmed) continue;

    const firstLine = trimmed.split('\n')[0] ?? '';
    const headingPrefix = firstLine.startsWith('#') ? `[${title} > ${firstLine.replace(/^#+\s*/, '')}]\n` : `[${title}]\n`;

    if (trimmed.length <= CHUNK_CHAR_TARGET) {
      chunks.push(`${headingPrefix}${trimmed}`);
      continue;
    }

    let start = 0;
    while (start < trimmed.length) {
      let end = Math.min(start + CHUNK_CHAR_TARGET, trimmed.length);
      if (end < trimmed.length) {
        const lastBreak = trimmed.lastIndexOf('\n', end);
        const lastSpace = trimmed.lastIndexOf(' ', end);
        if (lastBreak > start + 600) end = lastBreak;
        else if (lastSpace > start + 600) end = lastSpace;
      }

      const slice = trimmed.slice(start, end).trim();
      if (slice) {
        chunks.push(`${headingPrefix}${slice}`);
      }
      if (end >= trimmed.length) break;
      start = Math.max(end - CHUNK_CHAR_OVERLAP, start + 1);
    }
  }

  return chunks;
}

const orgCondition = (orgId: string) => ({ key: 'orgId', match: { value: orgId } });

export async function deleteDocumentFromQdrant(orgId: string, docId: string): Promise<void> {
  try {
    await qdrantClient.delete(env.QDRANT_COLLECTION, {
      wait: true,
      filter: {
        must: [orgCondition(orgId), { key: 'docId', match: { value: docId } }],
      },
    });
  } catch (err) {
    logger.warn({ err, docId }, 'Failed deleting Qdrant points for document');
  }
}

export async function indexDocumentInQdrant(doc: IKnowledgeDocument): Promise<{
  chunkCount: number;
  embeddingModel: string;
  indexedInQdrant: boolean;
}> {
  const docId = String(doc._id);
  const orgId = String(doc.orgId);
  const chunks = chunkMarkdownDocument(doc.title, doc.content);

  if (chunks.length === 0) {
    return { chunkCount: 0, embeddingModel: '', indexedInQdrant: false };
  }

  const embedded = await embedTexts(chunks);
  if (!embedded) {
    return { chunkCount: chunks.length, embeddingModel: 'text-fallback-only', indexedInQdrant: false };
  }

  await deleteDocumentFromQdrant(orgId, docId);

  const points = chunks.map((text, idx) => ({
    id: uuidToQdrantPointId(docId, idx),
    vector: {
      [embedded.vectorName]: embedded.vectors[idx]!,
    },
    payload: {
      orgId,
      docId,
      title: doc.title,
      category: doc.category,
      sourceUrl: doc.sourceUrl,
      chunkIndex: idx,
      text,
    },
  }));

  await qdrantClient.upsert(env.QDRANT_COLLECTION, {
    wait: true,
    points,
  });

  return {
    chunkCount: chunks.length,
    embeddingModel: embedded.model,
    indexedInQdrant: true,
  };
}

export async function retrieveContext(
  org: Pick<IOrganization, '_id' | 'docsUrl'>,
  query: string,
  topK: number,
  scoreThreshold: number,
): Promise<{ chunks: RetrievedChunk[]; mode: 'qdrant' | 'mongo_text' | 'none'; latencyMs: number }> {
  const startedAt = Date.now();
  // 1. Primary: Vector search in Qdrant via HF/OpenRouter embeddings
  try {
    const embedded = await embedTexts([query]);
    if (embedded && embedded.vectors[0]) {
      const results = await qdrantClient.query(env.QDRANT_COLLECTION, {
        query: embedded.vectors[0],
        using: embedded.vectorName,
        filter: { must: [orgCondition(String(org._id))] },
        limit: topK * 2,
        score_threshold: scoreThreshold,
        with_payload: true,
      });

      const perDocCount = new Map<string, number>();
      const diverseChunks: RetrievedChunk[] = [];

      for (const hit of results.points) {
        const payload = (hit.payload ?? {}) as Record<string, unknown>;
        const docId = String(payload.docId ?? '');
        const count = perDocCount.get(docId) ?? 0;
        if (count >= 2) continue;
        perDocCount.set(docId, count + 1);

        diverseChunks.push({
          docId,
          title: String(payload.title ?? 'Knowledge Base'),
          category: String(payload.category ?? 'company'),
          sourceUrl: String(payload.sourceUrl ?? org.docsUrl),
          score: Number(hit.score.toFixed(4)),
          chunkIndex:
            typeof payload.chunkIndex === 'number' ? payload.chunkIndex : undefined,
          text: String(payload.text ?? ''),
        });

        if (diverseChunks.length >= topK) break;
      }

      if (diverseChunks.length > 0) {
        return { chunks: diverseChunks, mode: 'qdrant', latencyMs: Date.now() - startedAt };
      }
    }
  } catch (err) {
    logger.warn({ err }, 'Qdrant vector retrieval failed; falling back to MongoDB text search');
  }

  // 2. Resilient fallback: MongoDB $text keyword search
  try {
    const textDocs = await KnowledgeDocumentModel.find(
      { orgId: org._id, $text: { $search: query } },
      { score: { $meta: 'textScore' } },
    )
      .sort({ score: { $meta: 'textScore' } })
      .limit(topK)
      .lean();

    if (textDocs.length > 0) {
      const chunks: RetrievedChunk[] = textDocs.map((d) => ({
        docId: String(d._id),
        title: d.title,
        category: d.category,
        sourceUrl: d.sourceUrl,
        score: 0.5,
        text: d.content.slice(0, 1800),
      }));
      return { chunks, mode: 'mongo_text', latencyMs: Date.now() - startedAt };
    }
  } catch (err) {
    logger.warn({ err }, 'MongoDB text fallback search failed');
  }

  return { chunks: [], mode: 'none', latencyMs: Date.now() - startedAt };
}
