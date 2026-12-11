import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

// Needs real MongoDB and Qdrant: `make test-integration`.
const mongoUri = process.env.TEST_MONGODB_URI;
const qdrantUrl = process.env.TEST_QDRANT_URL;

// Every text embeds to the same vector, so only the tenant filter can separate results.
vi.mock('../modules/ai/embeddings.service.js', () => ({
  embedTexts: async (texts: string[]) => ({
    vectorName: 'bge_small',
    model: 'test',
    vectors: texts.map(() => Array.from({ length: 384 }, () => 0.5)),
  }),
}));

describe.skipIf(!mongoUri || !qdrantUrl)('Tenant isolation', () => {
  let app: import('express').Express;
  const collection = `isolation_${Date.now()}`;
  type Org = { slug: string; id: string; token: string; userId: string };
  const orgs: Org[] = [];

  beforeAll(async () => {
    Object.assign(process.env, {
      MONGODB_URI: mongoUri,
      QDRANT_URL: qdrantUrl,
      QDRANT_API_KEY: '',
      QDRANT_COLLECTION: collection,
      JWT_ACCESS_SECRET: 'test_access_secret_min_16_characters',
      JWT_REFRESH_SECRET: 'test_refresh_secret_min_16_characters',
      ORG_CREATOR_EMAILS: 'alpha@example.com,beta@example.com',
    });

    const { connectMongo } = await import('../config/mongo.js');
    const { ensureQdrantCollection } = await import('../config/qdrant.js');
    const { createApp } = await import('../app.js');
    const { UserModel } = await import('../models/User.model.js');
    const jwt = (await import('jsonwebtoken')).default;
    await connectMongo();
    await mongoose.connection.db!.dropDatabase();
    await Promise.all(Object.values(mongoose.models).map((model) => model.init()));
    await ensureQdrantCollection();
    app = createApp();

    for (const slug of ['alpha', 'beta']) {
      const user = await UserModel.create({ name: slug, email: `${slug}@example.com`, emailVerified: true });
      const token = jwt.sign({ sub: String(user._id), type: 'access' }, process.env.JWT_ACCESS_SECRET!);
      const res = await request(app)
        .post('/api/orgs')
        .set('Authorization', `Bearer ${token}`)
        .send({ slug: `org-${slug}`, name: slug });
      expect(res.status).toBe(201);
      const { OrganizationModel } = await import('../models/Organization.model.js');
      const org = await OrganizationModel.findOne({ slug: `org-${slug}` });
      orgs.push({ slug: `org-${slug}`, id: String(org!._id), token, userId: String(user._id) });
    }
  }, 60_000);

  afterAll(async () => {
    const { qdrantClient } = await import('../config/qdrant.js');
    await qdrantClient.deleteCollection(collection);
    await mongoose.connection.db?.dropDatabase();
    await mongoose.disconnect();
  });

  const as = (org: Org) => ({ Authorization: `Bearer ${org.token}` });

  it('keeps knowledge base documents and search results inside their organization', async () => {
    const [alpha, beta] = orgs as [Org, Org];
    for (const org of orgs) {
      const res = await request(app)
        .post(`/api/o/${org.slug}/admin/kb`)
        .set(as(org))
        .send({ title: `${org.slug} handbook`, content: `Private zebra notes for ${org.slug} only.` });
      expect(res.status).toBe(201);
    }

    const list = await request(app).get(`/api/o/${alpha.slug}/admin/kb`).set(as(alpha));
    expect(list.body.documents.map((d: { title: string }) => d.title)).toEqual(['org-alpha handbook']);

    const { retrieveContext } = await import('../modules/ai/rag.service.js');
    for (const org of orgs) {
      const { chunks, mode } = await retrieveContext({ _id: new mongoose.Types.ObjectId(org.id), docsUrl: '' }, 'zebra', 5, 0);
      expect(mode).toBe('qdrant');
      expect(chunks.map((c) => c.title)).toEqual([`${org.slug} handbook`]);
    }

    const betaDocs = await request(app).get(`/api/o/${beta.slug}/admin/kb`).set(as(beta));
    const betaDocId = betaDocs.body.documents[0]._id as string;
    const stolen = await request(app).delete(`/api/o/${alpha.slug}/admin/kb/${betaDocId}`).set(as(alpha));
    expect(stolen.status).toBe(404);
  });

  it('refuses staff of one organization on another', async () => {
    const [alpha, beta] = orgs as [Org, Org];
    for (const path of ['admin/kb', 'admin/tickets', 'admin/traces', 'admin/analytics', 'admin/members', 'admin/ai-config']) {
      const res = await request(app).get(`/api/o/${beta.slug}/${path}`).set(as(alpha));
      expect(res.status, path).toBe(403);
    }
  });

  it('hides conversations and tickets across organizations, even from their owner', async () => {
    const [alpha, beta] = orgs as [Org, Org];
    const { ConversationModel } = await import('../models/Conversation.model.js');
    const conv = await ConversationModel.create({ orgId: alpha.id, userId: alpha.userId });
    const ticket = await request(app)
      .post(`/api/o/${alpha.slug}/tickets/escalate`)
      .set(as(alpha))
      .send({ conversationId: String(conv._id), subject: 'Help me', reason: 'Something broke' });
    expect(ticket.status).toBe(201);

    expect((await request(app).get(`/api/o/${beta.slug}/chat/conversations/${conv._id}`).set(as(alpha))).status).toBe(404);
    expect((await request(app).get(`/api/o/${beta.slug}/chat/history`).set(as(alpha))).body.total).toBe(0);
    expect((await request(app).get(`/api/o/${beta.slug}/tickets/mine`).set(as(alpha))).body.tickets).toEqual([]);
    const detail = await request(app).get(`/api/o/${beta.slug}/admin/tickets/${ticket.body.ticket._id}`).set(as(beta));
    expect(detail.status).toBe(404);
  });

  it('blocks organization creation by unapproved accounts', async () => {
    const { UserModel } = await import('../models/User.model.js');
    const jwt = (await import('jsonwebtoken')).default;
    const user = await UserModel.create({ name: 'Mallory', email: 'mallory@example.com', emailVerified: true });
    const token = jwt.sign({ sub: String(user._id), type: 'access' }, process.env.JWT_ACCESS_SECRET!);
    const res = await request(app).post('/api/orgs').set('Authorization', `Bearer ${token}`).send({ slug: 'mallory', name: 'Mallory' });
    expect(res.status).toBe(403);
  });
});
