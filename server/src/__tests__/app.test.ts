import request from 'supertest';
import { describe, expect, it } from 'vitest';

// Ensure required test secrets exist before importing app
process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/lensbot_test';
process.env.JWT_ACCESS_SECRET =
  process.env.JWT_ACCESS_SECRET || 'test_access_secret_min_16_characters';
process.env.JWT_REFRESH_SECRET =
  process.env.JWT_REFRESH_SECRET || 'test_refresh_secret_min_16_characters';

const { createApp } = await import('../app.js');

describe('Express App Security & Route Contracts', () => {
  const app = createApp();

  it('rejects unauthenticated requests to /api/auth/me', async () => {
    const res = await request(app).get('/api/auth/me');
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });

  it('rejects /api/chat/history without JWT or x-guest-session-id', async () => {
    const res = await request(app).get('/api/chat/history');
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('SESSION_REQUIRED');
  });

  it('validates strong passwords on /api/auth/signup', async () => {
    const res = await request(app).post('/api/auth/signup').send({
      name: 'Test User',
      email: 'test@virallens.com',
      password: 'weak',
    });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('rejects short/guessable x-guest-session-id headers', async () => {
    const res = await request(app)
      .get('/api/chat/history')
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

  it('returns 404 JSON for unknown routes', async () => {
    const res = await request(app).get('/api/does-not-exist');
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });
});
