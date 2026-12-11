import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type Database from 'better-sqlite3';
import { createDatabase } from '../src/db';
import { seedAdmin } from '../src/seedAdmin';

interface UserRow {
  id: number;
  name: string;
  email: string;
  role: string;
  password_hash: string;
}

describe('seedAdmin', () => {
  let tempDir: string;
  let db: Database.Database;

  beforeAll(() => {
    // Use an isolated temporary SQLite file on disk so tests never touch dev data.
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-booking-seed-admin-test-'));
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

  it('creates an admin user with a bcrypt-hashed password and returns { status: "created", userId }', async () => {
    const result = await seedAdmin(db, {
      name: 'Admin User',
      email: 'admin@example.com',
      password: 'AdminPassword123!',
    });

    const savedUser = db
      .prepare('SELECT id, name, email, role, password_hash FROM users WHERE email = ?')
      .get('admin@example.com') as UserRow | undefined;

    expect(savedUser).toBeDefined();
    expect(savedUser?.name).toBe('Admin User');
    expect(savedUser?.email).toBe('admin@example.com');
    expect(savedUser?.role).toBe('admin');
    expect(savedUser?.password_hash).not.toBe('AdminPassword123!');
    expect(await bcrypt.compare('AdminPassword123!', savedUser!.password_hash)).toBe(true);

    expect(result).toEqual({
      status: 'created',
      userId: savedUser!.id,
    });
  });

  it('returns { status: "already_exists", userId } and keeps one row when called twice with the same email', async () => {
    const firstResult = await seedAdmin(db, {
      name: 'Admin User',
      email: 'admin@example.com',
      password: 'AdminPassword123!',
    });
    expect(firstResult.status).toBe('created');

    const secondResult = await seedAdmin(db, {
      name: 'Admin User',
      email: 'admin@example.com',
      password: 'AdminPassword123!',
    });

    expect(secondResult).toEqual({
      status: 'already_exists',
      userId: firstResult.userId,
    });

    const row = db
      .prepare('SELECT COUNT(*) AS count FROM users WHERE email = ?')
      .get('admin@example.com') as { count: number };
    expect(row.count).toBe(1);
  });

  it('throws a clear error and does not promote or duplicate an existing regular user', async () => {
    const passwordHash = await bcrypt.hash('UserPassword123!', 10);
    db.prepare('INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)').run(
      'Alice',
      'alice@example.com',
      passwordHash,
      'user'
    );

    await expect(
      seedAdmin(db, {
        name: 'Alice',
        email: 'alice@example.com',
        password: 'AdminPassword123!',
      })
    ).rejects.toThrow('Cannot seed admin: a non-admin user already exists with this email');

    const rows = db
      .prepare('SELECT id, role FROM users WHERE email = ?')
      .all('alice@example.com') as Array<{ id: number; role: string }>;

    expect(rows).toHaveLength(1);
    expect(rows[0]?.role).toBe('user');
  });
});
