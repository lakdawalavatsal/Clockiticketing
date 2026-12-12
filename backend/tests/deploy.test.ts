import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type Database from 'better-sqlite3';
import { createApp } from '../src/app';
import { loadServerConfig, parseCorsOrigins } from '../src/config';
import { createDatabase } from '../src/db';

describe('Deployment configuration, CORS, and persistent SQLite storage', () => {
  let tempDir: string;
  let dbPath: string;
  let db: Database.Database;

  beforeAll(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-booking-deploy-'));
    dbPath = path.join(tempDir, 'var', 'data', 'mounted.sqlite');
    db = createDatabase(dbPath);
  });

  afterAll(() => {
    db.close();
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it('parses CORS origins and server configuration cleanly', () => {
    expect(parseCorsOrigins(undefined)).toEqual([]);
    expect(parseCorsOrigins('  https://clockiticketing.onrender.com/ , http://localhost:5173/ ')).toEqual([
      'https://clockiticketing.onrender.com',
      'http://localhost:5173',
    ]);

    const config = loadServerConfig({
      PORT: '10000',
      DATABASE_PATH: ' /var/data/ticket-booking.sqlite ',
      JWT_SECRET: 'test-secret',
      CORS_ORIGIN: 'https://clockiticketing.onrender.com/',
    });

    expect(config).toEqual({
      port: 10000,
      databasePath: '/var/data/ticket-booking.sqlite',
      jwtSecret: 'test-secret',
      corsOrigins: ['https://clockiticketing.onrender.com'],
    });
  });

  it('creates nested directories under DATABASE_PATH and persists data across reopen', () => {
    expect(fs.existsSync(dbPath)).toBe(true);

    db.prepare(
      'INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)'
    ).run('Mounted Test', 'mounted@example.com', 'hash', 'user');

    db.close();
    db = createDatabase(dbPath);

    const row = db
      .prepare('SELECT email FROM users WHERE email = ?')
      .get('mounted@example.com') as { email: string } | undefined;

    expect(row?.email).toBe('mounted@example.com');
  });

  it('allows CORS only from configured frontend origins and passes requests without Origin', async () => {
    const allowedOrigin = 'https://clockiticketing.onrender.com';
    const app = createApp(db, {
      jwtSecret: 'test-secret',
      corsOrigins: [allowedOrigin],
    });

    // Render health checks / server-to-server requests without Origin succeed
    const healthRes = await request(app).get('/api/health');
    expect(healthRes.status).toBe(200);
    expect(healthRes.headers['access-control-allow-origin']).toBeUndefined();

    // Allowed frontend preflight
    const preflightAllowed = await request(app)
      .options('/api/events')
      .set('Origin', allowedOrigin);
    expect(preflightAllowed.status).toBe(204);
    expect(preflightAllowed.headers['access-control-allow-origin']).toBe(allowedOrigin);
    expect(preflightAllowed.headers['access-control-allow-methods']).toContain('GET');
    expect(preflightAllowed.headers['access-control-allow-headers']).toContain('Authorization');
    expect(preflightAllowed.headers.vary).toBe('Origin');

    // Allowed frontend GET request
    const allowedGet = await request(app)
      .get('/api/health')
      .set('Origin', allowedOrigin);
    expect(allowedGet.status).toBe(200);
    expect(allowedGet.headers['access-control-allow-origin']).toBe(allowedOrigin);

    // Disallowed origin preflight and request are rejected without Access-Control-Allow-Origin
    const disallowedPreflight = await request(app)
      .options('/api/events')
      .set('Origin', 'https://untrusted.example');
    expect(disallowedPreflight.status).toBe(403);
    expect(disallowedPreflight.headers['access-control-allow-origin']).toBeUndefined();

    const disallowedGet = await request(app)
      .get('/api/health')
      .set('Origin', 'https://untrusted.example');
    expect(disallowedGet.status).toBe(403);
    expect(disallowedGet.body).toEqual({ error: 'Origin not allowed' });
    expect(disallowedGet.headers['access-control-allow-origin']).toBeUndefined();
  });
});
