import bcrypt from 'bcryptjs';
import express, { type Express } from 'express';
import type Database from 'better-sqlite3';

/**
 * Creates the Express application without starting a listening socket,
 * allowing tests to invoke routes directly via Supertest.
 */
export function createApp(db: Database.Database): Express {
  const app = express();
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    db.prepare('SELECT 1').get();
    res.status(200).json({ status: 'ok' });
  });

  app.post('/api/auth/register', async (req, res) => {
    const { name, email, password } = req.body as {
      name: string;
      email: string;
      password: string;
    };

    const passwordHash = await bcrypt.hash(password, 10);
    const role = 'user';

    const result = db
      .prepare('INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)')
      .run(name, email, passwordHash, role);

    res.status(201).json({
      user: {
        id: Number(result.lastInsertRowid),
        name,
        email,
        role,
      },
    });
  });

  return app;
}
