import bcrypt from 'bcryptjs';
import express, { type Express } from 'express';
import type Database from 'better-sqlite3';

function isUniqueConstraintError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: unknown }).code === 'SQLITE_CONSTRAINT_UNIQUE'
  );
}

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

    try {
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
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        res.status(409).json({ error: 'Email is already registered' });
        return;
      }
      throw error;
    }
  });

  return app;
}
