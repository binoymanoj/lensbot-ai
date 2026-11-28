import Groq from 'groq-sdk';
import OpenAI from 'openai';
import { env } from '../../config/env.js';
import { AppError } from '../../utils/errors.js';
import { logger } from '../../utils/logger.js';

export interface ChatMessageParam {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface TokenUsage {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  estimated: boolean;
}

export interface StreamChunkEvent {
  type: 'delta' | 'done';
  text?: string;
  provider: 'groq' | 'openrouter';
  model: string;
  fallbackUsed: boolean;
  promptTokens?: number;
  completionTokens?: number;
  usageEstimated?: boolean;
}

export function estimateTokensFromText(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return Math.max(1, Math.ceil(trimmed.length / 4));
}

export function estimateMessagesTokens(messages: ChatMessageParam[]): number {
  return messages.reduce((sum, m) => sum + estimateTokensFromText(m.content) + 4, 0);
}

function buildUsage(
  rawUsage: { prompt_tokens?: number | null; completion_tokens?: number | null; total_tokens?: number | null } | null | undefined,
  messages: ChatMessageParam[],
  completionText: string,
): TokenUsage {
  if (
    rawUsage &&
    typeof rawUsage.prompt_tokens === 'number' &&
    typeof rawUsage.completion_tokens === 'number'
  ) {
    const promptTokens = rawUsage.prompt_tokens;
    const completionTokens = rawUsage.completion_tokens;
    const totalTokens = rawUsage.total_tokens ?? promptTokens + completionTokens;
    return { promptTokens, completionTokens, totalTokens, estimated: false };
  }
  const promptTokens = estimateMessagesTokens(messages);
  const completionTokens = estimateTokensFromText(completionText);
  return {
    promptTokens,
    completionTokens,
    totalTokens: promptTokens + completionTokens,
    estimated: true,
  };
}

const groqClient = env.GROQ_API_KEY ? new Groq({ apiKey: env.GROQ_API_KEY }) : null;
const openRouterClient = env.OPENROUTER_API_KEY
  ? new OpenAI({
      baseURL: 'https://openrouter.ai/api/v1',
      apiKey: env.OPENROUTER_API_KEY,
      defaultHeaders: {
        'HTTP-Referer': env.CLIENT_URL,
        'X-Title': 'LensBot ViralLens Support',
      },
    })
  : null;

// Simple in-memory circuit breaker for Groq upstream reliability
let groqConsecutiveFailures = 0;
let groqCircuitOpenUntil = 0;
const FAILURE_THRESHOLD = 3;
const CIRCUIT_COOLDOWN_MS = 60_000;

function isGroqAvailable(): boolean {
  if (!groqClient) return false;
  if (Date.now() < groqCircuitOpenUntil) return false;
  return true;
}

function recordGroqSuccess(): void {
  groqConsecutiveFailures = 0;
  groqCircuitOpenUntil = 0;
}

function recordGroqFailure(err: unknown): void {
  groqConsecutiveFailures += 1;
  if (groqConsecutiveFailures >= FAILURE_THRESHOLD) {
    groqCircuitOpenUntil = Date.now() + CIRCUIT_COOLDOWN_MS;
    logger.warn({ err, cooldownMs: CIRCUIT_COOLDOWN_MS }, 'Groq circuit breaker opened');
  }
}

export function ensureAnyLlmConfigured(): void {
  if (!groqClient && !openRouterClient) {
    throw new AppError(
      503,
      'AI_NOT_CONFIGURED',
      'No AI provider API key is configured. Please set GROQ_API_KEY or OPENROUTER_API_KEY in .env.',
    );
  }
}

export async function generateCompletion(options: {
  messages: ChatMessageParam[];
  groqModel: string;
  openRouterModels: string[];
  temperature?: number;
  maxTokens?: number;
  jsonMode?: boolean;
}): Promise<{
  content: string;
  provider: 'groq' | 'openrouter';
  model: string;
  fallbackUsed: boolean;
  usage: TokenUsage;
}> {
  ensureAnyLlmConfigured();

  if (isGroqAvailable() && groqClient) {
    try {
      const response = await groqClient.chat.completions.create(
        {
          model: options.groqModel,
          messages: options.messages,
          temperature: options.temperature ?? 0,
          max_tokens: options.maxTokens ?? 400,
          ...(options.jsonMode ? { response_format: { type: 'json_object' } } : {}),
        },
        { timeout: 10000 },
      );
      recordGroqSuccess();
      const content = response.choices[0]?.message?.content ?? '';
      return {
        content,
        provider: 'groq',
        model: options.groqModel,
        fallbackUsed: false,
        usage: buildUsage(response.usage, options.messages, content),
      };
    } catch (err) {
      recordGroqFailure(err);
      logger.warn({ err, model: options.groqModel }, 'Groq completion failed; trying OpenRouter');
    }
  }

  if (openRouterClient) {
    for (const model of options.openRouterModels) {
      try {
        const response = await openRouterClient.chat.completions.create(
          {
            model,
            messages: options.messages,
            temperature: options.temperature ?? 0,
            max_tokens: options.maxTokens ?? 400,
            ...(options.jsonMode ? { response_format: { type: 'json_object' } } : {}),
          },
          { timeout: 15000 },
        );
        const content = response.choices[0]?.message?.content ?? '';
        return {
          content,
          provider: 'openrouter',
          model,
          fallbackUsed: true,
          usage: buildUsage(response.usage, options.messages, content),
        };
      } catch (err) {
        logger.warn({ err, model }, 'OpenRouter completion attempt failed');
      }
    }
  }

  throw new AppError(502, 'AI_UPSTREAM_FAILED', 'Both primary and fallback AI providers failed.');
}

export async function* streamChatCompletion(options: {
  messages: ChatMessageParam[];
  groqModel: string;
  openRouterModels: string[];
  temperature?: number;
  maxTokens?: number;
  signal?: AbortSignal;
}): AsyncGenerator<StreamChunkEvent> {
  ensureAnyLlmConfigured();

  if (isGroqAvailable() && groqClient) {
    let emittedAny = false;
    let assembled = '';
    let reportedUsage:
      | { prompt_tokens?: number | null; completion_tokens?: number | null; total_tokens?: number | null }
      | undefined;
    try {
      const stream = await groqClient.chat.completions.create(
        {
          model: options.groqModel,
          messages: options.messages,
          temperature: options.temperature ?? 0.2,
          max_tokens: options.maxTokens ?? 1024,
          stream: true,
        },
        { timeout: 12000, signal: options.signal },
      );

      for await (const chunk of stream) {
        const chunkWithUsage = chunk as unknown as {
          usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number };
          x_groq?: { usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number } };
        };
        if (chunkWithUsage.x_groq?.usage) {
          reportedUsage = chunkWithUsage.x_groq.usage;
        } else if (chunkWithUsage.usage) {
          reportedUsage = chunkWithUsage.usage;
        }

        const delta = chunk.choices[0]?.delta?.content;
        if (delta) {
          emittedAny = true;
          assembled += delta;
          yield {
            type: 'delta',
            text: delta,
            provider: 'groq',
            model: options.groqModel,
            fallbackUsed: false,
          };
        }
      }

      recordGroqSuccess();
      const usage = buildUsage(reportedUsage, options.messages, assembled);
      yield {
        type: 'done',
        provider: 'groq',
        model: options.groqModel,
        fallbackUsed: false,
        promptTokens: usage.promptTokens,
        completionTokens: usage.completionTokens,
        usageEstimated: usage.estimated,
      };
      return;
    } catch (err) {
      if (options.signal?.aborted) throw err;
      recordGroqFailure(err);
      logger.warn(
        { err, emittedAny, model: options.groqModel },
        'Groq stream failed; falling back to OpenRouter',
      );
      if (emittedAny) {
        throw err;
      }
    }
  }

  if (openRouterClient) {
    for (const model of options.openRouterModels) {
      let emittedAny = false;
      let assembled = '';
      let reportedUsage:
        | { prompt_tokens?: number | null; completion_tokens?: number | null; total_tokens?: number | null }
        | undefined;
      try {
        const stream = await openRouterClient.chat.completions.create(
          {
            model,
            messages: options.messages,
            temperature: options.temperature ?? 0.2,
            max_tokens: options.maxTokens ?? 1024,
            stream: true,
            stream_options: { include_usage: true },
          },
          { timeout: 18000, signal: options.signal },
        );

        for await (const chunk of stream) {
          if (chunk.usage) {
            reportedUsage = chunk.usage;
          }
          const delta = chunk.choices[0]?.delta?.content;
          if (delta) {
            emittedAny = true;
            assembled += delta;
            yield {
              type: 'delta',
              text: delta,
              provider: 'openrouter',
              model,
              fallbackUsed: true,
            };
          }
        }

        const usage = buildUsage(reportedUsage, options.messages, assembled);
        yield {
          type: 'done',
          provider: 'openrouter',
          model,
          fallbackUsed: true,
          promptTokens: usage.promptTokens,
          completionTokens: usage.completionTokens,
          usageEstimated: usage.estimated,
        };
        return;
      } catch (err) {
        if (options.signal?.aborted) throw err;
        logger.warn({ err, model, emittedAny }, 'OpenRouter stream attempt failed');
        if (emittedAny) throw err;
      }
    }
  }

  throw new AppError(502, 'AI_UPSTREAM_FAILED', 'Unable to stream response from AI providers.');
}

export async function runPromptGuardScore(
  text: string,
  guardModel: string,
): Promise<{ score: number | null; usage?: TokenUsage }> {
  if (!groqClient || !isGroqAvailable()) return { score: null };

  const messages: ChatMessageParam[] = [{ role: 'user', content: text }];
  try {
    const res = await groqClient.chat.completions.create(
      {
        model: guardModel,
        messages,
        temperature: 0,
        max_tokens: 20,
      },
      { timeout: 4000 },
    );
    const raw = (res.choices[0]?.message?.content ?? '').trim();
    const usage = buildUsage(res.usage, messages, raw);
    const numeric = Number.parseFloat(raw);
    if (!Number.isNaN(numeric)) {
      return { score: numeric, usage };
    }
    const floatMatch = raw.match(/\b([01](?:\.\d+)?)\b/);
    if (floatMatch?.[1]) {
      return { score: Number.parseFloat(floatMatch[1]), usage };
    }
    const lower = raw.toLowerCase();
    if (lower.includes('jailbreak') || lower.includes('injection') || lower.includes('malicious')) {
      return { score: 1, usage };
    }
    return { score: 0, usage };
  } catch (err) {
    logger.debug({ err, guardModel }, 'Groq Prompt Guard check skipped/failed; relying on heuristic + router');
    return { score: null };
  }
}
