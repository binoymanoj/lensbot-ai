import { env } from '../../config/env.js';
import { AiConfigModel, type GuardrailStrictness, type IAiConfig } from '../../models/AiConfig.model.js';

export interface EffectiveAiConfig {
  primaryModel: string;
  routerModel: string;
  guardModel: string;
  fallbackModel: string;
  secondaryFallbackModel: string;
  temperature: number;
  ragTopK: number;
  ragScoreThreshold: number;
  guardrailStrictness: GuardrailStrictness;
  customSystemAddendum: string;
  updatedAt?: Date;
}

const cache = new Map<string, { value: EffectiveAiConfig; expiresAt: number }>();
const CACHE_TTL_MS = 30_000;

export function getDefaultAiConfig(): EffectiveAiConfig {
  return {
    primaryModel: env.GROQ_PRIMARY_MODEL,
    routerModel: env.GROQ_ROUTER_MODEL,
    guardModel: env.GROQ_GUARD_MODEL,
    fallbackModel: env.OPENROUTER_FALLBACK_MODEL,
    secondaryFallbackModel: env.OPENROUTER_SECONDARY_MODEL,
    temperature: 0.2,
    ragTopK: env.RAG_TOP_K,
    ragScoreThreshold: env.RAG_SCORE_THRESHOLD,
    guardrailStrictness: 'strict',
    customSystemAddendum: '',
  };
}

export async function getEffectiveAiConfig(orgId: string): Promise<EffectiveAiConfig> {
  const cached = cache.get(orgId);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.value;
  }

  const defaults = getDefaultAiConfig();
  const doc = await AiConfigModel.findOne({ orgId }).lean<IAiConfig | null>();

  const effective: EffectiveAiConfig = doc
    ? {
        primaryModel: doc.primaryModel || defaults.primaryModel,
        routerModel: doc.routerModel || defaults.routerModel,
        guardModel: doc.guardModel || defaults.guardModel,
        fallbackModel: doc.fallbackModel || defaults.fallbackModel,
        secondaryFallbackModel: doc.secondaryFallbackModel || defaults.secondaryFallbackModel,
        temperature: doc.temperature ?? defaults.temperature,
        ragTopK: doc.ragTopK ?? defaults.ragTopK,
        ragScoreThreshold: doc.ragScoreThreshold ?? defaults.ragScoreThreshold,
        guardrailStrictness: doc.guardrailStrictness ?? defaults.guardrailStrictness,
        customSystemAddendum: doc.customSystemAddendum ?? '',
        updatedAt: doc.updatedAt,
      }
    : defaults;

  cache.set(orgId, { value: effective, expiresAt: Date.now() + CACHE_TTL_MS });
  return effective;
}

export async function updateEffectiveAiConfig(
  orgId: string,
  updates: Partial<EffectiveAiConfig>,
  adminUserId: string,
): Promise<EffectiveAiConfig> {
  const current = await getEffectiveAiConfig(orgId);

  // Models are stored only once someone changes them, so env defaults keep applying otherwise.
  const models = Object.fromEntries(
    (['primaryModel', 'routerModel', 'guardModel', 'fallbackModel', 'secondaryFallbackModel'] as const)
      .filter((key) => updates[key] !== undefined && updates[key] !== current[key])
      .map((key) => [key, updates[key]]),
  );

  const merged = {
    ...models,
    temperature: updates.temperature ?? current.temperature,
    ragTopK: updates.ragTopK ?? current.ragTopK,
    ragScoreThreshold: updates.ragScoreThreshold ?? current.ragScoreThreshold,
    guardrailStrictness: updates.guardrailStrictness ?? current.guardrailStrictness,
    customSystemAddendum: updates.customSystemAddendum ?? current.customSystemAddendum,
    updatedBy: adminUserId,
  };

  await AiConfigModel.findOneAndUpdate(
    { orgId },
    { $set: merged },
    { upsert: true, new: true },
  );

  cache.delete(orgId);
  return getEffectiveAiConfig(orgId);
}
