import express from 'express';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { requireAdmin, requireAuth } from '../src/middleware/auth';

const TEST_JWT_SECRET = 'test-only-jwt-secret';

function createTestApp() {
  const app = express();
  app.post('/admin-only', requireAuth(TEST_JWT_SECRET), requireAdmin, (_req, res) => {
    res.status(200).json({ ok: true });
  });
  return app;
}

describe('Auth and Admin middleware', () => {
  it('returns 401 with { error: "Authentication required" } when no token is provided', async () => {
    const app = createTestApp();
    const response = await request(app).post('/admin-only');

    expect(response.status).toBe(401);
    expect(response.body).toEqual({ error: 'Authentication required' });
  });

  it('returns 403 with { error: "Admin access required" } for a valid token with role "user"', async () => {
    const app = createTestApp();
    const userToken = jwt.sign({ userId: 1, role: 'user' }, TEST_JWT_SECRET, {
      expiresIn: '1h',
    });

    const response = await request(app)
      .post('/admin-only')
      .set('Authorization', `Bearer ${userToken}`);

    expect(response.status).toBe(403);
    expect(response.body).toEqual({ error: 'Admin access required' });
  });
});
