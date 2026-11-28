import { describe, expect, it } from 'vitest';
import { chunkMarkdownDocument } from '../modules/ai/rag.service.js';
import { VIRALLENS_SEED_DOCS } from '../scripts/virallensKbData.js';

describe('RAG Markdown Chunking & ViralLens KB', () => {
  it('preserves document title and markdown section headings in chunks', () => {
    const md = `# Overview
ViralLens builds AI-native software and marketing systems.

## RAG Systems
We build production RAG pipelines with Qdrant and guardrails.`;

    const chunks = chunkMarkdownDocument('ViralLens Solutions', md);
    expect(chunks.length).toBe(2);
    expect(chunks[0]).toContain('[ViralLens Solutions > Overview]');
    expect(chunks[1]).toContain('[ViralLens Solutions > RAG Systems]');
  });

  it('splits oversized sections into overlapping chunks', () => {
    const longParagraph = 'ViralLens AI engineering builds scalable systems. '.repeat(80);
    const chunks = chunkMarkdownDocument('Long Doc', `# Section\n${longParagraph}`);
    expect(chunks.length).toBeGreaterThan(1);
    for (const chunk of chunks) {
      expect(chunk.length).toBeLessThanOrEqual(1800);
    }
  });

  it('chunks all 12 ViralLens + subdomain KB documents cleanly', () => {
    expect(VIRALLENS_SEED_DOCS.length).toBe(12);
    let totalChunks = 0;
    for (const doc of VIRALLENS_SEED_DOCS) {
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
