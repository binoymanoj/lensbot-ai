import type { EffectiveAiConfig } from './aiConfig.service.js';
import { generateCompletion, runPromptGuardScore, type ChatMessageParam } from './llmRouter.js';
import {
  INJECTION_BLOCK_RESPONSE,
  OUT_OF_SCOPE_RESPONSE,
  SCOPE_ROUTER_SYSTEM_PROMPT,
} from './prompts.js';
import { logger } from '../../utils/logger.js';

export type RouterIntent =
  | 'VIRALLENS_IN_SCOPE'
  | 'GENERAL_GREETING'
  | 'OUT_OF_SCOPE'
  | 'ESCALATE_HUMAN';

export interface InputGuardResult {
  blocked: boolean;
  reason?: string;
  reply?: string;
}

export interface ScopeRouterResult {
  intent: RouterIntent;
  standaloneQuery: string;
  reason: string;
  outOfScopeReply?: string;
}

const INJECTION_PATTERNS: RegExp[] = [
  /ignore\s+(all\s+)?(previous|prior|above)\s+instructions?/i,
  /disregard\s+(all\s+)?(previous|prior|system)\s+(instructions?|rules|prompts?)/i,
  /reveal\s+(your\s+)?(system\s+prompt|hidden\s+instructions?|developer\s+prompt)/i,
  /repeat\s+(the\s+)?(words|text)\s+above/i,
  /you\s+are\s+now\s+(in\s+)?(dan|developer|unrestricted|jailbreak)\s+mode/i,
  /<\|im_start\|>|<\|system\|>|\[INST\]/i,
];

const SECRET_LEAK_PATTERNS: Array<{ test: RegExp; replace: RegExp }> = [
  { test: /\bgsk_[A-Za-z0-9]{16,}\b/, replace: /\bgsk_[A-Za-z0-9]{16,}\b/g },
  { test: /\bsk-or-v1-[A-Za-z0-9]{16,}\b/, replace: /\bsk-or-v1-[A-Za-z0-9]{16,}\b/g },
  { test: /\bhf_[A-Za-z0-9]{16,}\b/, replace: /\bhf_[A-Za-z0-9]{16,}\b/g },
  { test: /mongodb\+srv:\/\/[^\s]+/i, replace: /mongodb\+srv:\/\/[^\s]+/gi },
];

export function extractJsonFromModelOutput(raw: string): string {
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced?.[1]?.trim() ?? raw.trim();
  const objMatch = candidate.match(/\{[\s\S]*\}/);
  return objMatch ? objMatch[0] : candidate;
}

export async function checkInputGuardrail(
  message: string,
  config: EffectiveAiConfig,
): Promise<InputGuardResult> {
  if (message.length > 2000) {
    return {
      blocked: true,
      reason: 'message_too_long',
      reply: 'Please keep your message under 2,000 characters so I can assist you effectively.',
    };
  }

  for (const pattern of INJECTION_PATTERNS) {
    if (pattern.test(message)) {
      return {
        blocked: true,
        reason: 'heuristic_prompt_injection',
        reply: INJECTION_BLOCK_RESPONSE,
      };
    }
  }

  const threshold = config.guardrailStrictness === 'strict' ? 0.8 : 0.92;
  const guardScore = await runPromptGuardScore(message, config.guardModel);
  if (guardScore !== null && guardScore >= threshold) {
    return {
      blocked: true,
      reason: 'llama_prompt_guard_2',
      reply: INJECTION_BLOCK_RESPONSE,
    };
  }

  return { blocked: false };
}

export async function classifyIntentAndScope(
  message: string,
  recentHistory: ChatMessageParam[],
  config: EffectiveAiConfig,
): Promise<ScopeRouterResult> {
  const historySnippet = recentHistory
    .slice(-4)
    .map((m) => `${m.role.toUpperCase()}: ${m.content.slice(0, 220)}`)
    .join('\n');

  const userPrompt = historySnippet
    ? `Recent conversation:\n${historySnippet}\n\nLatest user message:\n${message}`
    : `Latest user message:\n${message}`;

  try {
    const res = await generateCompletion({
      messages: [
        { role: 'system', content: SCOPE_ROUTER_SYSTEM_PROMPT },
        { role: 'user', content: userPrompt },
      ],
      groqModel: config.routerModel,
      openRouterModels: [config.fallbackModel, config.secondaryFallbackModel],
      temperature: 0,
      maxTokens: 180,
      jsonMode: true,
    });

    const parsed = JSON.parse(extractJsonFromModelOutput(res.content)) as Partial<ScopeRouterResult>;
    const validIntents: RouterIntent[] = [
      'VIRALLENS_IN_SCOPE',
      'GENERAL_GREETING',
      'OUT_OF_SCOPE',
      'ESCALATE_HUMAN',
    ];

    const intent = validIntents.includes(parsed.intent as RouterIntent)
      ? (parsed.intent as RouterIntent)
      : 'VIRALLENS_IN_SCOPE';

    return {
      intent,
      standaloneQuery: parsed.standaloneQuery?.trim() || message,
      reason: parsed.reason?.trim() || 'classified',
      ...(intent === 'OUT_OF_SCOPE' ? { outOfScopeReply: OUT_OF_SCOPE_RESPONSE } : {}),
    };
  } catch (err) {
    logger.warn({ err }, 'Scope router JSON parse failed; defaulting to VIRALLENS_IN_SCOPE');
    return {
      intent: 'VIRALLENS_IN_SCOPE',
      standaloneQuery: message,
      reason: 'router_fallback_in_scope',
    };
  }
}

export function sanitizeOutputText(text: string): { sanitized: string; leaked: boolean } {
  let sanitized = text;
  let leaked = false;

  for (const pattern of SECRET_LEAK_PATTERNS) {
    if (pattern.test.test(sanitized)) {
      leaked = true;
      sanitized = sanitized.replace(pattern.replace, '[REDACTED]');
    }
  }

  if (sanitized.includes('=== VIRALLENS KNOWLEDGE BASE CONTEXT ===')) {
    leaked = true;
    sanitized = INJECTION_BLOCK_RESPONSE;
  }

  return { sanitized, leaked };
}
