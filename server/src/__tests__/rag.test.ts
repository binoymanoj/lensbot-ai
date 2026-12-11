import { describe, expect, it } from 'vitest';
import { chunkMarkdownDocument } from '../modules/ai/rag.service.js';
import { createOrgSchema } from '../modules/orgs/orgs.schema.js';
import { createKbSchema } from '../modules/kb/kb.schema.js';
import { loadSeedOrgs } from '../scripts/seedDocs.js';

describe('RAG Markdown Chunking & seed KB', () => {
  it('preserves document title and markdown section headings in chunks', () => {
    const md = `# Overview
Acme builds software.

## RAG Systems
We build production RAG pipelines with Qdrant and guardrails.`;

    const chunks = chunkMarkdownDocument('Acme Solutions', md);
    expect(chunks.length).toBe(2);
    expect(chunks[0]).toContain('[Acme Solutions > Overview]');
    expect(chunks[1]).toContain('[Acme Solutions > RAG Systems]');
  });

  it('splits oversized sections into overlapping chunks', () => {
    const longParagraph = 'Acme engineering builds scalable systems. '.repeat(80);
    const chunks = chunkMarkdownDocument('Long Doc', `# Section\n${longParagraph}`);
    expect(chunks.length).toBeGreaterThan(1);
    for (const chunk of chunks) {
      expect(chunk.length).toBeLessThanOrEqual(1800);
    }
  });

  it('loads and chunks every seed KB document', () => {
    const seeds = loadSeedOrgs();
    for (const { profile } of seeds) {
      expect(createOrgSchema.safeParse(profile).success).toBe(true);
    }
    const docs = seeds.flatMap((seed) => seed.docs);
    expect(docs.length).toBeGreaterThanOrEqual(12);
    let totalChunks = 0;
    for (const doc of docs) {
      expect(createKbSchema.safeParse(doc).success).toBe(true);
      const chunks = chunkMarkdownDocument(doc.title, doc.content);
      expect(chunks.length).toBeGreaterThan(0);
      totalChunks += chunks.length;
    }
    expect(totalChunks).toBeGreaterThanOrEqual(20);
  });

  it('uses port 443 for portless HTTPS Qdrant Cloud URLs and keeps explicit/local ports', async () => {
    const { resolveQdrantPort } = await import('../config/qdrant.js');
    expect(resolveQdrantPort('https://example-cluster.cloud.qdrant.io')).toBe(443);
    expect(resolveQdrantPort('https://example-cluster.cloud.qdrant.io:6333')).toBe(6333);
    expect(resolveQdrantPort('http://localhost:6333')).toBe(6333);
  });
});
