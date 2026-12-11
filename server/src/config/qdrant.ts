import { QdrantClient } from '@qdrant/js-client-rest';
import { env } from './env.js';
import { logger } from '../utils/logger.js';

export const BGE_SMALL_VECTOR_NAME = 'bge_small';
export const BGE_SMALL_VECTOR_DIM = 384;
export const NEMOTRON_FREE_VECTOR_NAME = 'nemotron_free';
export const NEMOTRON_FREE_VECTOR_DIM = 2048;

export type QdrantVectorName = typeof BGE_SMALL_VECTOR_NAME | typeof NEMOTRON_FREE_VECTOR_NAME;

export function resolveQdrantPort(rawUrl: string): number {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.port) {
      return Number(parsed.port);
    }
    return parsed.protocol === 'https:' ? 443 : 6333;
  } catch {
    return 6333;
  }
}

export const qdrantClient = new QdrantClient({
  url: env.QDRANT_URL.trim(),
  port: resolveQdrantPort(env.QDRANT_URL.trim()),
  apiKey: env.QDRANT_API_KEY.trim() || undefined,
  checkCompatibility: false,
});

async function createCollectionWithNamedVectors(): Promise<void> {
  await qdrantClient.createCollection(env.QDRANT_COLLECTION, {
    vectors: {
      [BGE_SMALL_VECTOR_NAME]: {
        size: BGE_SMALL_VECTOR_DIM,
        distance: 'Cosine',
      },
      [NEMOTRON_FREE_VECTOR_NAME]: {
        size: NEMOTRON_FREE_VECTOR_DIM,
        distance: 'Cosine',
      },
    },
  });

  await qdrantClient.createPayloadIndex(env.QDRANT_COLLECTION, {
    field_name: 'docId',
    field_schema: 'keyword',
  });

  await qdrantClient.createPayloadIndex(env.QDRANT_COLLECTION, {
    field_name: 'category',
    field_schema: 'keyword',
  });
}

/** Idempotent. `is_tenant` makes Qdrant co-locate each organization's vectors. */
async function ensureTenantIndex(): Promise<void> {
  await qdrantClient.createPayloadIndex(env.QDRANT_COLLECTION, {
    field_name: 'orgId',
    field_schema: { type: 'keyword', is_tenant: true },
  });
}

export async function ensureQdrantCollection(): Promise<void> {
  try {
    const collections = await qdrantClient.getCollections();
    const exists = collections.collections.some((c) => c.name === env.QDRANT_COLLECTION);

    if (!exists) {
      await createCollectionWithNamedVectors();
      await ensureTenantIndex();
      logger.info({ collection: env.QDRANT_COLLECTION }, 'Created Qdrant collection');
      return;
    }

    // Ensure existing empty collection includes both named vectors
    const info = await qdrantClient.getCollection(env.QDRANT_COLLECTION);
    const vectors = info.config?.params?.vectors as Record<string, unknown> | undefined;
    const hasNemotron = Boolean(vectors && NEMOTRON_FREE_VECTOR_NAME in vectors);
    if (!hasNemotron && (info.points_count ?? 0) === 0) {
      await qdrantClient.deleteCollection(env.QDRANT_COLLECTION);
      await createCollectionWithNamedVectors();
      logger.info(
        { collection: env.QDRANT_COLLECTION },
        'Recreated empty Qdrant collection with named primary + fallback vectors',
      );
    }
    await ensureTenantIndex();
  } catch (err) {
    logger.warn({ err }, 'Could not ensure Qdrant collection on startup (will retry on demand)');
  }
}

export async function isQdrantHealthy(): Promise<boolean> {
  try {
    await qdrantClient.getCollections();
    return true;
  } catch (err) {
    logger.warn({ err }, 'Qdrant health check failed');
    return false;
  }
}
