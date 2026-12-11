import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type Database from 'better-sqlite3';
import { createApp } from '../src/app';
import { createDatabase } from '../src/db';

describe('GET /api/health', () => {
  let tempDir: string;
  let db: Database.Database;

  beforeAll(() => {
    // Use an isolated temporary SQLite file on disk so tests never touch dev data.
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-booking-test-'));
    const testDbPath = path.join(tempDir, 'test.sqlite');
    db = createDatabase(testDbPath);
  });

  afterAll(() => {
    db.close();
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it('returns 200 and { status: "ok" } using a file-based SQLite database', async () => {
    const app = createApp(db);
    const response = await request(app).get('/api/health');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: 'ok' });
  });
});
