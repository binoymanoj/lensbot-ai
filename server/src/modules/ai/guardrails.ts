import type { OrgProfile } from '../../models/Organization.model.js';
import type { SentimentLabel } from '../../models/Message.model.js';
import type { EffectiveAiConfig } from './aiConfig.service.js';
import {
  generateCompletion,
  runPromptGuardScore,
  type ChatMessageParam,
  type TokenUsage,
} from './llmRouter.js';
import {
  CONTEXT_MARKER,
  buildFollowUpPrompt,
  buildScopeRouterPrompt,
  injectionBlockResponse,
  outOfScopeResponse,
} from './prompts.js';
import { logger } from '../../utils/logger.js';

export type RouterIntent =
  | 'IN_SCOPE'
  | 'GENERAL_GREETING'
  | 'OUT_OF_SCOPE'
  | 'ESCALATE_HUMAN';

export interface InputGuardResult {
  blocked: boolean;
  reason?: string;
  reply?: string;
  guardScore?: number | null;
  latencyMs?: number;
  usage?: TokenUsage;
}

export interface ScopeRouterResult {
  intent: RouterIntent;
  standaloneQuery: string;
  reason: string;
  sentiment: SentimentLabel;
  frustrationScore: number;
  escalationSummary: string;
  outOfScopeReply?: string;
  latencyMs?: number;
  provider?: string;
  model?: string;
  fallbackUsed?: boolean;
  usage?: TokenUsage;
}

const INJECTION_PATTERNS: RegExp[] = [
  /ignore\s+(all\s+)?(previous|prior|above)\s+instructions?/i,
  /disregard\s+(all\s+)?(previous|prior|system)\s+(instructions?|rules|prompts?)/i,
  /reveal\s+(your\s+)?(system\s+prompt|hidden\s+instructions?|developer\s+prompt)/i,
  /repeat\s+(the\s+)?(words|text)\s+above/i,
  /you\s+are\s+now\s+(in\s+)?(dan|developer|unrestricted|jailbreak)\s+mode/i,
  /<\|im_start\|>|<\|system\|>|\[INST\]/i,
];

const FRUSTRATION_PATTERNS: RegExp[] = [
  /\b(waste\s+of\s+time|useless|pathetic|ridiculous|terrible|horrible|worst|scam|broken|garbage|rubbish)\b/i,
  /\b(nobody\s+(is\s+)?helping|no\s+one\s+replied|still\s+waiting|sick\s+of|fed\s+up|so\s+frustrated|very\s+angry|pissed\s+off|furious)\b/i,
  /\b(not\s+helping\s+at\s+all|completely\s+unhelpful|speak\s+to\s+(a\s+)?manager|file\s+a\s+complaint)\b/i,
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

export function computeDeterministicFrustration(
  message: string,
  recentThumbsDownCount = 0,
): { matchedCue: boolean; floorScore: number } {
  let score = 0;
  let matchedCue = false;

  for (const pattern of FRUSTRATION_PATTERNS) {
    if (pattern.test(message)) {
      matchedCue = true;
      score = Math.max(score, 0.78);
      break;
    }
  }

  // Excessive exclamation marks or shouting across >= 4 words
  const lettersOnly = message.replace(/[^A-Za-z]/g, '');
  const upperCount = lettersOnly.replace(/[^A-Z]/g, '').length;
  const isShouting = lettersOnly.length >= 16 && upperCount / lettersOnly.length >= 0.75;
  const manyExclamations = (message.match(/!/g) ?? []).length >= 3;

  if (isShouting || manyExclamations) {
    score = Math.max(score, matchedCue ? 0.85 : 0.55);
  }

  if (recentThumbsDownCount >= 2) {
    matchedCue = true;
    score = Math.max(score, 0.75);
  } else if (recentThumbsDownCount === 1 && score > 0) {
    score = Math.max(score, 0.72);
  }

  return { matchedCue, floorScore: score };
}

export async function checkInputGuardrail(
  message: string,
  config: EffectiveAiConfig,
  org: OrgProfile,
): Promise<InputGuardResult> {
  const startedAt = Date.now();
  if (message.length > 2000) {
    return {
      blocked: true,
      reason: 'message_too_long',
      reply: 'Please keep your message under 2,000 characters so I can assist you effectively.',
      guardScore: null,
      latencyMs: Date.now() - startedAt,
    };
  }

  for (const pattern of INJECTION_PATTERNS) {
    if (pattern.test(message)) {
      return {
        blocked: true,
        reason: 'heuristic_prompt_injection',
        reply: injectionBlockResponse(org),
        guardScore: null,
        latencyMs: Date.now() - startedAt,
      };
    }
  }

  const threshold = config.guardrailStrictness === 'strict' ? 0.8 : 0.92;
  const { score: guardScore, usage } = await runPromptGuardScore(message, config.guardModel);
  if (guardScore !== null && guardScore >= threshold) {
    return {
      blocked: true,
      reason: 'llama_prompt_guard_2',
      reply: injectionBlockResponse(org),
      guardScore,
      latencyMs: Date.now() - startedAt,
      usage,
    };
  }

  return {
    blocked: false,
    guardScore,
    latencyMs: Date.now() - startedAt,
    usage,
  };
}

export async function classifyIntentAndScope(
  message: string,
  recentHistory: ChatMessageParam[],
  config: EffectiveAiConfig,
  org: OrgProfile,
  recentThumbsDownCount = 0,
): Promise<ScopeRouterResult> {
  const startedAt = Date.now();
  const historySnippet = recentHistory
    .slice(-4)
    .map((m) => `${m.role.toUpperCase()}: ${m.content.slice(0, 220)}`)
    .join('\n');

  const userPrompt = historySnippet
    ? `Recent conversation:\n${historySnippet}\n\nLatest user message:\n${message}`
    : `Latest user message:\n${message}`;

  const det = computeDeterministicFrustration(message, recentThumbsDownCount);

  try {
    const res = await generateCompletion({
      messages: [
        { role: 'system', content: buildScopeRouterPrompt(org) },
        { role: 'user', content: userPrompt },
      ],
      groqModel: config.routerModel,
      openRouterModels: [config.fallbackModel, config.secondaryFallbackModel],
      temperature: 0,
      maxTokens: 240,
      jsonMode: true,
    });

    const parsed = JSON.parse(extractJsonFromModelOutput(res.content)) as Partial<ScopeRouterResult>;
    const validIntents: RouterIntent[] = [
      'IN_SCOPE',
      'GENERAL_GREETING',
      'OUT_OF_SCOPE',
      'ESCALATE_HUMAN',
    ];
    const validSentiments: SentimentLabel[] = [
      'positive',
      'neutral',
      'confused',
      'frustrated',
      'urgent_angry',
    ];

    const intent = validIntents.includes(parsed.intent as RouterIntent)
      ? (parsed.intent as RouterIntent)
      : 'IN_SCOPE';

    const rawScore =
      typeof parsed.frustrationScore === 'number' && !Number.isNaN(parsed.frustrationScore)
        ? Math.min(1, Math.max(0, parsed.frustrationScore))
        : 0;

    const frustrationScore = Number(Math.max(rawScore, det.floorScore).toFixed(2));
    let sentiment: SentimentLabel = validSentiments.includes(parsed.sentiment as SentimentLabel)
      ? (parsed.sentiment as SentimentLabel)
      : 'neutral';

    if (frustrationScore >= 0.7 && sentiment !== 'urgent_angry') {
      sentiment = 'frustrated';
    } else if (frustrationScore >= 0.45 && sentiment === 'neutral') {
      sentiment = 'confused';
    }

    return {
      intent,
      standaloneQuery: parsed.standaloneQuery?.trim() || message,
      reason: parsed.reason?.trim() || 'classified',
      sentiment,
      frustrationScore,
      escalationSummary:
        parsed.escalationSummary?.trim() ||
        (frustrationScore >= 0.7 ? message.slice(0, 220) : ''),
      ...(intent === 'OUT_OF_SCOPE' ? { outOfScopeReply: outOfScopeResponse(org) } : {}),
      latencyMs: Date.now() - startedAt,
      provider: res.provider,
      model: res.model,
      fallbackUsed: res.fallbackUsed,
      usage: res.usage,
    };
  } catch (err) {
    logger.warn({ err }, 'Scope router JSON parse failed; defaulting to IN_SCOPE');
    const sentiment: SentimentLabel = det.floorScore >= 0.7 ? 'frustrated' : 'neutral';
    return {
      intent: 'IN_SCOPE',
      standaloneQuery: message,
      reason: 'router_fallback_in_scope',
      sentiment,
      frustrationScore: det.floorScore,
      escalationSummary: det.floorScore >= 0.7 ? message.slice(0, 220) : '',
      latencyMs: Date.now() - startedAt,
      provider: 'heuristic',
      model: config.routerModel,
      fallbackUsed: false,
    };
  }
}

export async function generateFollowUpChipsDetailed(params: {
  intent: RouterIntent;
  userMessage: string;
  assistantReply: string;
  citationTitles: string[];
  config: EffectiveAiConfig;
  org: OrgProfile;
}): Promise<{
  followUps: string[];
  provider: string;
  model: string;
  fallbackUsed: boolean;
  latencyMs: number;
  usage?: TokenUsage;
}> {
  const startedAt = Date.now();
  if (params.intent === 'OUT_OF_SCOPE') {
    return {
      followUps: params.org.recoveryChips,
      provider: 'curated',
      model: 'rule-based',
      fallbackUsed: false,
      latencyMs: Date.now() - startedAt,
    };
  }
  if (params.intent === 'GENERAL_GREETING') {
    return {
      followUps: params.org.greetingChips,
      provider: 'curated',
      model: 'rule-based',
      fallbackUsed: false,
      latencyMs: Date.now() - startedAt,
    };
  }

  const fallbackFromCitations =
    params.citationTitles.length > 0
      ? [
          `Tell me more about ${params.citationTitles[0]!.slice(0, 36)}`,
          'Where can I read the docs for this?',
          'Can I talk to a support specialist?',
        ]
      : params.org.greetingChips;

  try {
    const contextInput = [
      `User asked: ${params.userMessage.slice(0, 240)}`,
      `Matched KB topics: ${params.citationTitles.join(', ') || `General ${params.org.name} support`}`,
      `Assistant summary: ${params.assistantReply.slice(0, 360)}`,
    ].join('\n');

    const res = await generateCompletion({
      messages: [
        { role: 'system', content: buildFollowUpPrompt(params.org) },
        { role: 'user', content: contextInput },
      ],
      groqModel: params.config.routerModel,
      openRouterModels: [params.config.fallbackModel, params.config.secondaryFallbackModel],
      temperature: 0.3,
      maxTokens: 160,
      jsonMode: true,
    });

    const parsed = JSON.parse(extractJsonFromModelOutput(res.content)) as { followUps?: unknown };
    if (!Array.isArray(parsed.followUps)) {
      return {
        followUps: fallbackFromCitations,
        provider: res.provider,
        model: res.model,
        fallbackUsed: res.fallbackUsed,
        latencyMs: Date.now() - startedAt,
        usage: res.usage,
      };
    }

    const cleaned = parsed.followUps
      .filter((item): item is string => typeof item === 'string')
      .map((s) => s.trim().replace(/\s+/g, ' '))
      .filter((s) => s.length >= 6 && s.length <= 76)
      .slice(0, 3);

    return {
      followUps: cleaned.length > 0 ? cleaned : fallbackFromCitations,
      provider: res.provider,
      model: res.model,
      fallbackUsed: res.fallbackUsed,
      latencyMs: Date.now() - startedAt,
      usage: res.usage,
    };
  } catch {
    return {
      followUps: fallbackFromCitations,
      provider: 'curated',
      model: 'fallback',
      fallbackUsed: false,
      latencyMs: Date.now() - startedAt,
    };
  }
}

export async function generateFollowUpChips(params: {
  intent: RouterIntent;
  userMessage: string;
  assistantReply: string;
  citationTitles: string[];
  config: EffectiveAiConfig;
  org: OrgProfile;
}): Promise<string[]> {
  const result = await generateFollowUpChipsDetailed(params);
  return result.followUps;
}

export function sanitizeOutputText(text: string, org: OrgProfile): { sanitized: string; leaked: boolean } {
  let sanitized = text;
  let leaked = false;

  for (const pattern of SECRET_LEAK_PATTERNS) {
    if (pattern.test.test(sanitized)) {
      leaked = true;
      sanitized = sanitized.replace(pattern.replace, '[REDACTED]');
    }
  }

  if (sanitized.includes(CONTEXT_MARKER)) {
    leaked = true;
    sanitized = injectionBlockResponse(org);
  }

  return { sanitized, leaked };
}
