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

  return app;
}
