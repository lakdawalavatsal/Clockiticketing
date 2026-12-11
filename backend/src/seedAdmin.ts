import bcrypt from 'bcryptjs';
import type Database from 'better-sqlite3';

export interface SeedAdminInput {
  name: string;
  email: string;
  password: string;
}

export type SeedAdminResult =
  | { status: 'created'; userId: number }
  | { status: 'already_exists'; userId: number };

interface ExistingUserRow {
  id: number;
  role: string;
}

/**
 * Inserts a new user with the 'admin' role and a bcrypt-hashed password
 * into the provided SQLite database, or returns 'already_exists' for an existing admin.
 */
export async function seedAdmin(
  db: Database.Database,
  input: SeedAdminInput
): Promise<SeedAdminResult> {
  const existing = db
    .prepare('SELECT id, role FROM users WHERE email = ?')
    .get(input.email) as ExistingUserRow | undefined;

  if (existing) {
    if (existing.role !== 'admin') {
      throw new Error('Cannot seed admin: a non-admin user already exists with this email');
    }

    return {
      status: 'already_exists',
      userId: existing.id,
    };
  }

  const passwordHash = await bcrypt.hash(input.password, 10);

  const result = db
    .prepare('INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)')
    .run(input.name, input.email, passwordHash, 'admin');

  return {
    status: 'created',
    userId: Number(result.lastInsertRowid),
  };
}
