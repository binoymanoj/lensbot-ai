import bcrypt from 'bcrypt';
import { env } from '../config/env.js';
import { connectMongo, disconnectMongo } from '../config/mongo.js';
import { ensureQdrantCollection } from '../config/qdrant.js';
import { KnowledgeDocumentModel } from '../models/KnowledgeDocument.model.js';
import { MembershipModel } from '../models/Membership.model.js';
import { OrganizationModel } from '../models/Organization.model.js';
import { UserModel } from '../models/User.model.js';
import { createKbDocument, updateKbDocument } from '../modules/kb/kb.service.js';
import { sha256 } from '../utils/crypto.js';
import { logger } from '../utils/logger.js';
import { normalizeTextInput } from '../utils/sanitize.js';
import { loadSeedOrgs, type SeedOrg } from './seedDocs.js';

async function seedAdmin() {
  const email = env.ADMIN_SEED_EMAIL.toLowerCase();
  let admin = await UserModel.findOne({ email });
  if (!admin) {
    admin = await UserModel.create({
      name: env.ADMIN_SEED_NAME,
      email,
      passwordHash: await bcrypt.hash(env.ADMIN_SEED_PASSWORD, env.BCRYPT_ROUNDS),
      emailVerified: true,
    });
    logger.info('Seeded initial admin user');
  } else if (!admin.emailVerified) {
    // Never promote an account someone else may have registered with this address.
    const withHash = await UserModel.findById(admin._id).select('+passwordHash');
    if (!withHash?.passwordHash || !(await bcrypt.compare(env.ADMIN_SEED_PASSWORD, withHash.passwordHash))) {
      throw new Error('An unverified account already uses ADMIN_SEED_EMAIL with a different password.');
    }
    admin.emailVerified = true;
    await admin.save();
  }
  return admin;
}

async function seedOrg({ profile, docs }: SeedOrg, adminId: string) {
  // Existing organizations are left as edited in the admin portal.
  const org =
    (await OrganizationModel.findOne({ slug: profile.slug })) ??
    (await OrganizationModel.create({ ...profile, createdBy: adminId }));
  await MembershipModel.updateOne(
    { orgId: org._id, userId: adminId },
    { $setOnInsert: { role: 'owner' } },
    { upsert: true },
  );

  for (const item of docs) {
    const expectedHash = sha256(normalizeTextInput(item.content));
    const existing = await KnowledgeDocumentModel.findOne({ orgId: org._id, title: item.title });

    if (!existing) {
      await createKbDocument(org, { ...item, createdBy: adminId });
      logger.info({ org: org.slug, title: item.title }, 'Created & indexed seed KB document');
    } else if (existing.contentHash !== expectedHash || existing.status !== 'indexed') {
      await updateKbDocument(org, String(existing._id), item);
      logger.info({ org: org.slug, title: item.title }, 'Updated & re-indexed seed KB document');
    }
  }
}

async function runSeed() {
  if (!env.ADMIN_SEED_EMAIL || !env.ADMIN_SEED_PASSWORD || env.ADMIN_SEED_PASSWORD.length < 8) {
    throw new Error(
      'ADMIN_SEED_EMAIL and ADMIN_SEED_PASSWORD (min 8 chars) must be set in root .env before running seed.',
    );
  }

  await connectMongo();
  await ensureQdrantCollection();
  const admin = await seedAdmin();
  for (const seed of loadSeedOrgs()) {
    await seedOrg(seed, String(admin._id));
  }
  await disconnectMongo();
  logger.info('Seed completed successfully');
}

runSeed().catch((err) => {
  logger.error({ err }, 'Seed failed');
  process.exit(1);
});
