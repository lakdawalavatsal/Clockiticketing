import bcrypt from 'bcryptjs';
import type Database from 'better-sqlite3';

export interface SeedAdminInput {
  name: string;
  email: string;
  password: string;
}

export interface SeedAdminCreatedResult {
  status: 'created';
  userId: number;
}

/**
 * Inserts a new user with the 'admin' role and a bcrypt-hashed password
 * into the provided SQLite database.
 */
export async function seedAdmin(
  db: Database.Database,
  input: SeedAdminInput
): Promise<SeedAdminCreatedResult> {
  const passwordHash = await bcrypt.hash(input.password, 10);

  const result = db
    .prepare('INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)')
    .run(input.name, input.email, passwordHash, 'admin');

  return {
    status: 'created',
    userId: Number(result.lastInsertRowid),
  };
}
