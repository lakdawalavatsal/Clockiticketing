import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type Database from 'better-sqlite3';
import { createApp } from '../src/app';
import { createDatabase } from '../src/db';

const TEST_JWT_SECRET = 'test-only-jwt-secret';

describe('POST /api/events', () => {
  let tempDir: string;
  let db: Database.Database;

  beforeAll(() => {
    // Use an isolated temporary SQLite file on disk so tests never touch dev data.
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-booking-events-test-'));
    const testDbPath = path.join(tempDir, 'test.sqlite');
    db = createDatabase(testDbPath);
  });

  afterAll(() => {
    db.close();
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it('returns 401 with { error: "Authentication required" } when posting without a token', async () => {
    const app = createApp(db, { jwtSecret: TEST_JWT_SECRET });

    const response = await request(app).post('/api/events').send({
      eventCode: 'EVT-101',
      name: 'Tech Conference',
      venue: 'City Hall',
      category: 'conference',
      dateTime: '2027-06-15T10:00:00.000Z',
      ticketPrice: 50,
      seatsAvailable: 100,
    });

    expect(response.status).toBe(401);
    expect(response.body).toEqual({ error: 'Authentication required' });
  });

  it('returns 403 with { error: "Admin access required" } when a non-admin user posts an event', async () => {
    const app = createApp(db, { jwtSecret: TEST_JWT_SECRET });
    const userToken = jwt.sign({ userId: 1, role: 'user' }, TEST_JWT_SECRET, {
      expiresIn: '1h',
    });

    const response = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${userToken}`)
      .send({
        eventCode: 'EVT-101',
        name: 'Tech Conference',
        venue: 'City Hall',
        category: 'conference',
        dateTime: '2027-06-15T10:00:00.000Z',
        ticketPrice: 50,
        seatsAvailable: 100,
      });

    expect(response.status).toBe(403);
    expect(response.body).toEqual({ error: 'Admin access required' });
  });
});
