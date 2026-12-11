import { createApp } from './app.js';
import { env } from './config/env.js';
import { connectMongo, disconnectMongo } from './config/mongo.js';
import { ensureQdrantCollection } from './config/qdrant.js';
import { logger } from './utils/logger.js';

async function bootstrap() {
  await connectMongo();
  await ensureQdrantCollection();

  if (!env.GROQ_API_KEY && !env.OPENROUTER_API_KEY) {
    logger.warn('Neither GROQ_API_KEY nor OPENROUTER_API_KEY is set — AI chat endpoints will return 503 until configured.');
  }
  if (!env.HF_API_TOKEN) {
    logger.warn('HF_API_TOKEN is not set — RAG will use MongoDB text fallback until Hugging Face token is added.');
  }

  const app = createApp();
  const server = app.listen(env.PORT, () => {
    logger.info({ port: env.PORT, env: env.NODE_ENV }, 'LensBot server listening');
  });

  const shutdown = async (signal: string) => {
    logger.info({ signal }, 'Shutting down server gracefully');
    server.close(async () => {
      await disconnectMongo();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

bootstrap().catch((err) => {
  logger.error({ err }, 'Fatal startup error');
  process.exit(1);
});
