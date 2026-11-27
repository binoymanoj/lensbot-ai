import Groq from 'groq-sdk';
import OpenAI from 'openai';
import { env } from '../../config/env.js';
import { AppError } from '../../utils/errors.js';
import { logger } from '../../utils/logger.js';

export interface ChatMessageParam {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface StreamChunkEvent {
  type: 'delta' | 'done';
  text?: string;
  provider: 'groq' | 'openrouter';
  model: string;
  fallbackUsed: boolean;
  promptTokens?: number;
  completionTokens?: number;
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
      return { content, provider: 'groq', model: options.groqModel, fallbackUsed: false };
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
        return { content, provider: 'openrouter', model, fallbackUsed: true };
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
        const delta = chunk.choices[0]?.delta?.content;
        if (delta) {
          emittedAny = true;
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
      yield {
        type: 'done',
        provider: 'groq',
        model: options.groqModel,
        fallbackUsed: false,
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
      try {
        const stream = await openRouterClient.chat.completions.create(
          {
            model,
            messages: options.messages,
            temperature: options.temperature ?? 0.2,
            max_tokens: options.maxTokens ?? 1024,
            stream: true,
          },
          { timeout: 18000, signal: options.signal },
        );

        for await (const chunk of stream) {
          const delta = chunk.choices[0]?.delta?.content;
          if (delta) {
            emittedAny = true;
            yield {
              type: 'delta',
              text: delta,
              provider: 'openrouter',
              model,
              fallbackUsed: true,
            };
          }
        }

        yield {
          type: 'done',
          provider: 'openrouter',
          model,
          fallbackUsed: true,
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

export async function runPromptGuardScore(text: string, guardModel: string): Promise<number | null> {
  if (!groqClient || !isGroqAvailable()) return null;

  try {
    const res = await groqClient.chat.completions.create(
      {
        model: guardModel,
        messages: [{ role: 'user', content: text }],
        temperature: 0,
        max_tokens: 20,
      },
      { timeout: 4000 },
    );
    const raw = (res.choices[0]?.message?.content ?? '').trim();
    const numeric = Number.parseFloat(raw);
    if (!Number.isNaN(numeric)) {
      return numeric;
    }
    const floatMatch = raw.match(/\b([01](?:\.\d+)?)\b/);
    if (floatMatch?.[1]) {
      return Number.parseFloat(floatMatch[1]);
    }
    const lower = raw.toLowerCase();
    if (lower.includes('jailbreak') || lower.includes('injection') || lower.includes('malicious')) {
      return 1;
    }
    return 0;
  } catch (err) {
    logger.debug({ err, guardModel }, 'Groq Prompt Guard check skipped/failed; relying on heuristic + router');
    return null;
  }
}
