import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';

/**
 * Opens a persistent file-based SQLite database.
 * Rejects ':memory:' paths so persistence requirements are always honored.
 */
export function createDatabase(dbPath: string): Database.Database {
  if (!dbPath || dbPath === ':memory:') {
    throw new Error('A file-based SQLite path is required (in-memory databases are not allowed).');
  }

  fs.mkdirSync(path.dirname(dbPath), { recursive: true });

  const db = new Database(dbPath);
  db.pragma('foreign_keys = ON');
  return db;
}
