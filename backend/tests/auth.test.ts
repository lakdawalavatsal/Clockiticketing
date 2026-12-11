import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type Database from 'better-sqlite3';
import { createApp } from '../src/app';
import { createDatabase } from '../src/db';

interface UserRow {
  id: number;
  name: string;
  email: string;
  role: string;
  password_hash: string;
}

const TEST_JWT_SECRET = 'test-only-jwt-secret';

describe('Auth API', () => {
  let tempDir: string;
  let db: Database.Database;

  beforeAll(() => {
    // Use an isolated temporary SQLite file on disk so tests never touch dev data.
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-booking-auth-test-'));
    const testDbPath = path.join(tempDir, 'test.sqlite');
    db = createDatabase(testDbPath);
  });

  beforeEach(() => {
    db.exec('DELETE FROM users');
  });

  afterAll(() => {
    db.close();
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  describe('POST /api/auth/register', () => {

  it('registers a new user with valid details, hashes the password, and returns 201 without sensitive fields', async () => {
    const app = createApp(db);

    const response = await request(app).post('/api/auth/register').send({
      name: 'Alice',
      email: 'alice@example.com',
      password: 'Password123!',
    });

    expect(response.status).toBe(201);
    expect(response.body.user).toMatchObject({
      name: 'Alice',
      email: 'alice@example.com',
      role: 'user',
    });
    expect(response.body.user.id).toBeDefined();
    expect(response.body.user).not.toHaveProperty('password');
    expect(response.body.user).not.toHaveProperty('passwordHash');

    const savedUser = db
      .prepare('SELECT id, name, email, role, password_hash FROM users WHERE email = ?')
      .get('alice@example.com') as UserRow | undefined;

    expect(savedUser).toBeDefined();
    expect(savedUser?.name).toBe('Alice');
    expect(savedUser?.role).toBe('user');
    expect(savedUser?.password_hash).toBeTypeOf('string');
    expect(savedUser?.password_hash).not.toBe('Password123!');
  });

  it('returns 409 and does not create a second user when registering the same email twice', async () => {
    const app = createApp(db);

    const firstResponse = await request(app).post('/api/auth/register').send({
      name: 'Bob',
      email: 'bob@example.com',
      password: 'Password123!',
    });
    expect(firstResponse.status).toBe(201);

    const secondResponse = await request(app).post('/api/auth/register').send({
      name: 'Bob Two',
      email: 'bob@example.com',
      password: 'DifferentPassword123!',
    });

    expect(secondResponse.status).toBe(409);
    expect(secondResponse.body).toEqual({ error: 'Email is already registered' });

    const row = db
      .prepare('SELECT COUNT(*) AS count FROM users WHERE email = ?')
      .get('bob@example.com') as { count: number };
    expect(row.count).toBe(1);
  });

  it('returns 400 and does not create a user when name, email, or password is missing, blank, or not a string', async () => {
    const app = createApp(db);

    const invalidPayloads: unknown[] = [
      {},
      { email: 'alice@example.com', password: 'Password123!' },
      { name: '   ', email: 'alice@example.com', password: 'Password123!' },
      { name: 123, email: 'alice@example.com', password: 'Password123!' },
      { name: 'Alice', password: 'Password123!' },
      { name: 'Alice', email: '   ', password: 'Password123!' },
      { name: 'Alice', email: true, password: 'Password123!' },
      { name: 'Alice', email: 'alice@example.com' },
      { name: 'Alice', email: 'alice@example.com', password: '   ' },
      { name: 'Alice', email: 'alice@example.com', password: 12345 },
    ];

    for (const payload of invalidPayloads) {
      const response = await request(app)
        .post('/api/auth/register')
        .send(payload as Record<string, unknown>);

      expect(response.status).toBe(400);
      expect(response.body).toEqual({ error: 'Name, email, and password are required' });
    }

    const row = db.prepare('SELECT COUNT(*) AS count FROM users').get() as { count: number };
    expect(row.count).toBe(0);
  });
  });

  describe('POST /api/auth/login', () => {
    it('logs in a registered user with valid credentials and returns 200 with a JWT token and user without sensitive fields', async () => {
      const app = createApp(db, { jwtSecret: TEST_JWT_SECRET });

      const registerResponse = await request(app).post('/api/auth/register').send({
        name: 'Alice',
        email: 'alice@example.com',
        password: 'Password123!',
      });
      expect(registerResponse.status).toBe(201);

      const loginResponse = await request(app).post('/api/auth/login').send({
        email: 'alice@example.com',
        password: 'Password123!',
      });

      expect(loginResponse.status).toBe(200);
      expect(typeof loginResponse.body.token).toBe('string');
      expect(loginResponse.body.token.split('.')).toHaveLength(3);
      expect(loginResponse.body.user).toMatchObject({
        id: registerResponse.body.user.id,
        name: 'Alice',
        email: 'alice@example.com',
        role: 'user',
      });
      expect(loginResponse.body).not.toHaveProperty('password');
      expect(loginResponse.body).not.toHaveProperty('passwordHash');
      expect(loginResponse.body.user).not.toHaveProperty('password');
      expect(loginResponse.body.user).not.toHaveProperty('passwordHash');
      expect(loginResponse.body.user).not.toHaveProperty('password_hash');
    });

    it('returns 401 with a generic error and no token or user for wrong password or unknown email', async () => {
      const app = createApp(db, { jwtSecret: TEST_JWT_SECRET });

      const registerResponse = await request(app).post('/api/auth/register').send({
        name: 'Alice',
        email: 'alice@example.com',
        password: 'Password123!',
      });
      expect(registerResponse.status).toBe(201);

      const wrongPasswordResponse = await request(app).post('/api/auth/login').send({
        email: 'alice@example.com',
        password: 'WrongPassword!',
      });

      expect(wrongPasswordResponse.status).toBe(401);
      expect(wrongPasswordResponse.body).toEqual({ error: 'Invalid email or password' });
      expect(wrongPasswordResponse.body).not.toHaveProperty('token');
      expect(wrongPasswordResponse.body).not.toHaveProperty('user');

      const unknownEmailResponse = await request(app).post('/api/auth/login').send({
        email: 'unknown@example.com',
        password: 'Password123!',
      });

      expect(unknownEmailResponse.status).toBe(401);
      expect(unknownEmailResponse.body).toEqual({ error: 'Invalid email or password' });
      expect(unknownEmailResponse.body).not.toHaveProperty('token');
      expect(unknownEmailResponse.body).not.toHaveProperty('user');
    });
  });
});
