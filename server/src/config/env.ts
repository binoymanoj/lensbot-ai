import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import { z } from 'zod';

// Load single root ../.env locally if present; fall back to local .env or process.env in Docker/Cloud
const candidateEnvPaths = [
  path.resolve(process.cwd(), '../.env'),
  path.resolve(process.cwd(), '.env'),
];

for (const envPath of candidateEnvPaths) {
  if (fs.existsSync(envPath)) {
    dotenv.config({ path: envPath, override: false });
    break;
  }
}

function rewriteLocalhostForDocker(url: string, serviceHost: string): string {
  if (process.env.RUNNING_IN_DOCKER !== 'true') {
    return url;
  }
  return url.replace(/\/\/(localhost|127\.0\.0\.1)(?=[:/]|$)/i, `//${serviceHost}`);
}

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().positive().default(8000),
  CLIENT_URL: z.string().url().default('http://localhost:3000'),
  ALLOWED_ORIGINS: z.string().default('http://localhost:3000'),
  COOKIE_DOMAIN: z.string().optional().default(''),

  MONGODB_URI: z.string().min(1, 'MONGODB_URI is required'),
  QDRANT_URL: z.string().url().default('http://localhost:6333'),
  QDRANT_API_KEY: z.string().optional().default(''),
  QDRANT_COLLECTION: z.string().min(1).default('lensbot_kb'),

  JWT_ACCESS_SECRET: z.string().min(16, 'JWT_ACCESS_SECRET must be at least 16 chars'),
  JWT_REFRESH_SECRET: z.string().min(16, 'JWT_REFRESH_SECRET must be at least 16 chars'),
  JWT_ACCESS_EXPIRES_IN: z.string().default('15m'),
  JWT_REFRESH_EXPIRES_IN: z.string().default('7d'),
  BCRYPT_ROUNDS: z.coerce.number().int().min(10).max(15).default(12),
  GOOGLE_CLIENT_ID: z.string().optional().default(''),

  GROQ_API_KEY: z.string().optional().default(''),
  GROQ_PRIMARY_MODEL: z.string().default('qwen/qwen3.8-27b'),
  GROQ_ROUTER_MODEL: z.string().default('qwen/qwen3.8-27b'),
  GROQ_GUARD_MODEL: z.string().default('meta-llama/llama-prompt-guard-2-86m'),

  OPENROUTER_API_KEY: z.string().optional().default(''),
  OPENROUTER_FALLBACK_MODEL: z.string().default('openrouter/free'),
  OPENROUTER_SECONDARY_MODEL: z.string().default('qwen/qwen3.8-27b:free'),
  OPENROUTER_EMBEDDING_MODEL: z.string().default('nvidia/nemotron-3.5-embed-1b:free'),

  HF_API_TOKEN: z.string().optional().default(''),
  HF_EMBEDDING_MODEL: z.string().default('BAAI/bge-small-en-v1.5'),

  RAG_TOP_K: z.coerce.number().int().min(1).max(20).default(5),
  RAG_SCORE_THRESHOLD: z.coerce.number().min(0).max(1).default(0.45),

  // Comma-separated emails allowed to create organizations and change models.
  ORG_CREATOR_EMAILS: z.string().optional().default(''),
  MAX_KB_DOCS_PER_ORG: z.coerce.number().int().positive().default(50),
  DAILY_AI_MESSAGES_PER_ORG: z.coerce.number().int().positive().default(200),

  ADMIN_SEED_NAME: z.string().optional().default('Admin'),
  ADMIN_SEED_EMAIL: z.string().optional().default(''),
  ADMIN_SEED_PASSWORD: z.string().optional().default(''),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

const raw = parsed.data;

export const env = {
  ...raw,
  MONGODB_URI: rewriteLocalhostForDocker(raw.MONGODB_URI, 'mongo'),
  QDRANT_URL: rewriteLocalhostForDocker(raw.QDRANT_URL, 'qdrant'),
  ALLOWED_ORIGINS_LIST: raw.ALLOWED_ORIGINS.split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
  ORG_CREATOR_EMAILS_LIST: [raw.ADMIN_SEED_EMAIL, ...raw.ORG_CREATOR_EMAILS.split(',')]
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean),
} as const;
