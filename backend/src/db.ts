import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';

/**
 * Opens a persistent file-based SQLite database.
 * Rejects ':memory:' paths so persistence requirements are always honored.
 */
export function createDatabase(dbPath: string): Database.Database {
  const normalizedPath = typeof dbPath === 'string' ? dbPath.trim() : '';
  if (!normalizedPath || normalizedPath === ':memory:') {
    throw new Error('A file-based SQLite path is required (in-memory databases are not allowed).');
  }

  fs.mkdirSync(path.dirname(normalizedPath), { recursive: true });

  const db = new Database(normalizedPath);
  db.pragma('foreign_keys = ON');
  db.pragma('journal_mode = WAL');
  db.pragma('busy_timeout = 5000');

  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'user',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      event_code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      venue TEXT NOT NULL,
      category TEXT NOT NULL,
      date_time TEXT NOT NULL,
      ticket_price REAL NOT NULL,
      seats_available INTEGER NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS bookings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id),
      event_id INTEGER NOT NULL REFERENCES events(id),
      tickets INTEGER NOT NULL CHECK (tickets >= 1),
      unit_price REAL NOT NULL CHECK (unit_price >= 0),
      total_price REAL NOT NULL CHECK (total_price >= 0),
      status TEXT NOT NULL DEFAULT 'confirmed' CHECK (status IN ('confirmed', 'cancelled')),
      booked_at TEXT NOT NULL
    );
  `);

  return db;
}
