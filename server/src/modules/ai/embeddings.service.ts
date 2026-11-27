import OpenAI from 'openai';
import {
  BGE_SMALL_VECTOR_DIM,
  BGE_SMALL_VECTOR_NAME,
  NEMOTRON_FREE_VECTOR_DIM,
  NEMOTRON_FREE_VECTOR_NAME,
  type QdrantVectorName,
} from '../../config/qdrant.js';
import { env } from '../../config/env.js';
import { logger } from '../../utils/logger.js';

const HF_SECONDARY_MODEL = 'sentence-transformers/all-MiniLM-L6-v2';

export interface EmbeddingBatchResult {
  vectors: number[][];
  model: string;
  vectorName: QdrantVectorName;
}

function l2Normalize(vec: number[]): number[] {
  const norm = Math.sqrt(vec.reduce((acc, v) => acc + v * v, 0));
  if (!norm) return vec;
  return vec.map((v) => v / norm);
}

function normalizeHfOutput(raw: unknown, expectedCount: number): number[][] {
  if (!Array.isArray(raw) || raw.length === 0) {
    throw new Error('Unexpected empty Hugging Face embedding response');
  }

  if (typeof raw[0] === 'number') {
    return [l2Normalize(raw as number[])];
  }

  if (Array.isArray(raw[0]) && typeof raw[0][0] === 'number') {
    const arr2d = raw as number[][];
    if (expectedCount === 1 && arr2d.length > 1 && arr2d[0]!.length === BGE_SMALL_VECTOR_DIM) {
      const dim = arr2d[0]!.length;
      const pooled = new Array<number>(dim).fill(0);
      for (const tokenVec of arr2d) {
        for (let i = 0; i < dim; i++) {
          pooled[i] = (pooled[i] ?? 0) + (tokenVec[i] ?? 0);
        }
      }
      return [l2Normalize(pooled.map((v) => v / arr2d.length))];
    }
    return arr2d.map((v) => l2Normalize(v));
  }

  if (Array.isArray(raw[0]) && Array.isArray(raw[0][0])) {
    const arr3d = raw as number[][][];
    return arr3d.map((tokens) => {
      const dim = tokens[0]?.length ?? BGE_SMALL_VECTOR_DIM;
      const pooled = new Array<number>(dim).fill(0);
      for (const tokenVec of tokens) {
        for (let i = 0; i < dim; i++) {
          pooled[i] = (pooled[i] ?? 0) + (tokenVec[i] ?? 0);
        }
      }
      return l2Normalize(pooled.map((v) => v / Math.max(tokens.length, 1)));
    });
  }

  throw new Error('Unrecognized Hugging Face embedding tensor shape');
}

async function callHfInferenceEmbeddings(model: string, texts: string[]): Promise<number[][]> {
  if (!env.HF_API_TOKEN) {
    throw new Error('HF_API_TOKEN is not configured');
  }

  const url = `https://router.huggingface.co/hf-inference/models/${model}/pipeline/feature-extraction`;
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.HF_API_TOKEN}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      inputs: texts,
      options: { wait_for_model: true },
    }),
    signal: AbortSignal.timeout(20000),
  });

  if (!response.ok) {
    const errBody = await response.text().catch(() => '');
    throw new Error(`HF Router ${response.status}: ${errBody.slice(0, 200)}`);
  }

  const data = (await response.json()) as unknown;
  const vectors = normalizeHfOutput(data, texts.length);

  if (vectors.some((v) => v.length !== BGE_SMALL_VECTOR_DIM)) {
    throw new Error(`Expected ${BGE_SMALL_VECTOR_DIM}-dim vector, got ${vectors[0]?.length}`);
  }
  return vectors;
}

// Track HF credit/hard-error cooldown so seed doesn't repeat doomed 402 calls
let hfDisabledUntil = 0;

export async function embedTexts(texts: string[]): Promise<EmbeddingBatchResult | null> {
  if (texts.length === 0) {
    return { vectors: [], model: env.HF_EMBEDDING_MODEL, vectorName: BGE_SMALL_VECTOR_NAME };
  }

  if (env.HF_API_TOKEN && Date.now() >= hfDisabledUntil) {
    for (const model of [env.HF_EMBEDDING_MODEL, HF_SECONDARY_MODEL]) {
      try {
        const vectors = await callHfInferenceEmbeddings(model, texts);
        return { vectors, model, vectorName: BGE_SMALL_VECTOR_NAME };
      } catch (err) {
        const msg = err instanceof Error ? err.message : '';
        if (msg.includes('402') || msg.includes('401')) {
          hfDisabledUntil = Date.now() + 5 * 60 * 1000;
          logger.warn({ err, model }, 'HF Inference returned auth/credit error; switching to OpenRouter embeddings');
          break;
        }
        logger.warn({ err, model }, 'HF embedding attempt failed');
      }
    }
  }

  if (env.OPENROUTER_API_KEY) {
    try {
      const client = new OpenAI({
        baseURL: 'https://openrouter.ai/api/v1',
        apiKey: env.OPENROUTER_API_KEY,
        defaultHeaders: {
          'HTTP-Referer': env.CLIENT_URL,
          'X-Title': 'LensBot ViralLens Support',
        },
      });
      const res = await client.embeddings.create({
        model: env.OPENROUTER_EMBEDDING_MODEL,
        input: texts,
      });
      const vectors = res.data.map((d) => l2Normalize(d.embedding));
      const dim = vectors[0]?.length;

      if (dim === BGE_SMALL_VECTOR_DIM) {
        return {
          vectors,
          model: env.OPENROUTER_EMBEDDING_MODEL,
          vectorName: BGE_SMALL_VECTOR_NAME,
        };
      }
      if (dim === NEMOTRON_FREE_VECTOR_DIM) {
        return {
          vectors,
          model: env.OPENROUTER_EMBEDDING_MODEL,
          vectorName: NEMOTRON_FREE_VECTOR_NAME,
        };
      }

      logger.warn(
        { dim },
        'OpenRouter embedding dimension does not match configured Qdrant named vectors',
      );
    } catch (err) {
      logger.warn({ err }, 'OpenRouter fallback embedding failed');
    }
  }

  return null;
}
