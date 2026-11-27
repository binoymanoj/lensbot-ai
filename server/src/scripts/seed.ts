import bcrypt from 'bcrypt';
import { env } from '../config/env.js';
import { connectMongo, disconnectMongo } from '../config/mongo.js';
import { ensureQdrantCollection } from '../config/qdrant.js';
import { KnowledgeDocumentModel } from '../models/KnowledgeDocument.model.js';
import { UserModel } from '../models/User.model.js';
import { createKbDocument, updateKbDocument } from '../modules/kb/kb.service.js';
import { sha256 } from '../utils/crypto.js';
import { logger } from '../utils/logger.js';
import { normalizeTextInput } from '../utils/sanitize.js';
import { VIRALLENS_SEED_DOCS } from './virallensKbData.js';

async function runSeed() {
  if (!env.ADMIN_SEED_EMAIL || !env.ADMIN_SEED_PASSWORD || env.ADMIN_SEED_PASSWORD.length < 8) {
    throw new Error(
      'ADMIN_SEED_EMAIL and ADMIN_SEED_PASSWORD (min 8 chars) must be set in root .env before running seed.',
    );
  }

  await connectMongo();
  await ensureQdrantCollection();

  // 1. Seed initial Admin user if missing
  let admin = await UserModel.findOne({ email: env.ADMIN_SEED_EMAIL.toLowerCase() });
  if (!admin) {
    const passwordHash = await bcrypt.hash(env.ADMIN_SEED_PASSWORD, env.BCRYPT_ROUNDS);
    admin = await UserModel.create({
      name: env.ADMIN_SEED_NAME,
      email: env.ADMIN_SEED_EMAIL.toLowerCase(),
      passwordHash,
      role: 'admin',
    });
    logger.info({ email: admin.email }, 'Seeded initial admin user');
  } else {
    logger.info({ email: admin.email }, 'Admin user already exists');
  }

  // 2. Seed/sync ViralLens + Subdomains Knowledge Base documents idempotently
  for (const item of VIRALLENS_SEED_DOCS) {
    const expectedHash = sha256(normalizeTextInput(item.content));
    const existing = await KnowledgeDocumentModel.findOne({ title: item.title });

    if (!existing) {
      await createKbDocument({
        ...item,
        createdBy: String(admin._id),
      });
      logger.info({ title: item.title }, 'Created & indexed seed KB document');
    } else if (existing.contentHash !== expectedHash || existing.status !== 'indexed') {
      await updateKbDocument(String(existing._id), {
        category: item.category,
        sourceUrl: item.sourceUrl,
        content: item.content,
      });
      logger.info({ title: item.title }, 'Updated & re-indexed seed KB document');
    }
  }

  await disconnectMongo();
  logger.info({ totalDocs: VIRALLENS_SEED_DOCS.length }, 'Seed completed successfully');
}

runSeed().catch((err) => {
  logger.error({ err }, 'Seed failed');
  process.exit(1);
});
