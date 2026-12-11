import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';

// Ensure required test secrets exist before importing app
process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/lensbot_test';
process.env.JWT_ACCESS_SECRET =
  process.env.JWT_ACCESS_SECRET || 'test_access_secret_min_16_characters';
process.env.JWT_REFRESH_SECRET =
  process.env.JWT_REFRESH_SECRET || 'test_refresh_secret_min_16_characters';

const { createApp } = await import('../app.js');
const { OrganizationModel } = await import('../models/Organization.model.js');

// Route contracts are checked without a database; org lookup is the only query they reach.
vi.spyOn(OrganizationModel, 'findOne').mockResolvedValue({ slug: 'docker', docsUrl: '' } as never);

describe('Express App Security & Route Contracts', () => {
  const app = createApp();

  it('rejects unauthenticated requests to /api/auth/me', async () => {
    const res = await request(app).get('/api/auth/me');
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });

  it('rejects /api/o/docker/chat/history without JWT or x-guest-session-id', async () => {
    const res = await request(app).get('/api/o/docker/chat/history');
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('SESSION_REQUIRED');
  });

  it('validates strong passwords on /api/auth/signup', async () => {
    const res = await request(app).post('/api/auth/signup').send({
      name: 'Test User',
      email: 'test@example.com',
      password: 'weak',
    });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('rejects short/guessable x-guest-session-id headers', async () => {
    const res = await request(app)
      .get('/api/o/docker/chat/history')
      .set('x-guest-session-id', 'short_guest_1');
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('SESSION_REQUIRED');
  });

  it('blocks untrusted cross-origin POST /api/auth/refresh (CSRF guard)', async () => {
    const res = await request(app)
      .post('/api/auth/refresh')
      .set('Origin', 'https://evil-attacker.example');
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('CSRF_ORIGIN_BLOCKED');
  });

  it('rejects non-HTTP(S) sourceUrl values in KB schema', async () => {
    const { createKbSchema } = await import('../modules/kb/kb.schema.js');
    const bad = createKbSchema.safeParse({
      title: 'XSS Test',
      category: 'company',
      sourceUrl: 'javascript:alert(1)',
      content: 'Valid content longer than twenty characters for testing.',
    });
    expect(bad.success).toBe(false);
  });

  it('rejects unauthenticated PATCH /api/o/docker/tickets/:id/guest-email without session', async () => {
    const res = await request(app)
      .patch('/api/o/docker/tickets/507f1f77bcf86cd799439011/guest-email')
      .send({ guestEmail: 'guest@example.com' });
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('SESSION_REQUIRED');
  });

  it('validates ticket id and guestEmail on PATCH /api/o/docker/tickets/:id/guest-email', async () => {
    const res = await request(app)
      .patch('/api/o/docker/tickets/not-a-valid-id/guest-email')
      .set('x-guest-session-id', 'guest_1234567890abcdef')
      .send({ guestEmail: 'not-an-email' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('requires authentication on /api/o/docker/admin/traces and /api/o/docker/admin/traces/:id', async () => {
    const listRes = await request(app).get('/api/o/docker/admin/traces');
    expect(listRes.status).toBe(401);
    expect(listRes.body.error.code).toBe('UNAUTHORIZED');

    const detailRes = await request(app).get('/api/o/docker/admin/traces/507f1f77bcf86cd799439011');
    expect(detailRes.status).toBe(401);
    expect(detailRes.body.error.code).toBe('UNAUTHORIZED');
  });

  it('validates body and returns 503 when Google SSO is unconfigured on /api/auth/google', async () => {
    const badRes = await request(app).post('/api/auth/google').send({ credential: 'short' });
    expect(badRes.status).toBe(400);
    expect(badRes.body.error.code).toBe('VALIDATION_ERROR');

    const validShapeRes = await request(app)
      .post('/api/auth/google')
      .send({ credential: 'header.payload.signature_longer_than_20_chars' });
    expect([401, 503]).toContain(validShapeRes.status);
  });

  it('returns 404 JSON for unknown routes', async () => {
    const res = await request(app).get('/api/does-not-exist');
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });
});
