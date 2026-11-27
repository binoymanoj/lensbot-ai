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

let cachedConfig: { value: EffectiveAiConfig; expiresAt: number } | null = null;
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

export async function getEffectiveAiConfig(): Promise<EffectiveAiConfig> {
  if (cachedConfig && cachedConfig.expiresAt > Date.now()) {
    return cachedConfig.value;
  }

  const defaults = getDefaultAiConfig();
  const doc = await AiConfigModel.findOne({ singletonKey: 'default' }).lean<IAiConfig | null>();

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

  cachedConfig = { value: effective, expiresAt: Date.now() + CACHE_TTL_MS };
  return effective;
}

export async function updateEffectiveAiConfig(
  updates: Partial<EffectiveAiConfig>,
  adminUserId: string,
): Promise<EffectiveAiConfig> {
  const defaults = getDefaultAiConfig();
  const current = await getEffectiveAiConfig();

  const merged = {
    singletonKey: 'default',
    primaryModel: updates.primaryModel ?? current.primaryModel ?? defaults.primaryModel,
    routerModel: updates.routerModel ?? current.routerModel ?? defaults.routerModel,
    guardModel: updates.guardModel ?? current.guardModel ?? defaults.guardModel,
    fallbackModel: updates.fallbackModel ?? current.fallbackModel ?? defaults.fallbackModel,
    secondaryFallbackModel:
      updates.secondaryFallbackModel ?? current.secondaryFallbackModel ?? defaults.secondaryFallbackModel,
    temperature: updates.temperature ?? current.temperature,
    ragTopK: updates.ragTopK ?? current.ragTopK,
    ragScoreThreshold: updates.ragScoreThreshold ?? current.ragScoreThreshold,
    guardrailStrictness: updates.guardrailStrictness ?? current.guardrailStrictness,
    customSystemAddendum: updates.customSystemAddendum ?? current.customSystemAddendum,
    updatedBy: adminUserId,
  };

  await AiConfigModel.findOneAndUpdate(
    { singletonKey: 'default' },
    { $set: merged },
    { upsert: true, new: true },
  );

  cachedConfig = null;
  return getEffectiveAiConfig();
}
