import 'dotenv/config';
import { createApp } from './app';
import { loadServerConfig } from './config';
import { createDatabase } from './db';

const { port, databasePath, jwtSecret, corsOrigins } = loadServerConfig();
const db = createDatabase(databasePath);
const app = createApp(db, { jwtSecret, corsOrigins });

const server = app.listen(port, () => {
  console.log(`Server listening on port ${port}`);
});

function shutdown(): void {
  server.close(() => {
    db.close();
  });
}

process.once('SIGTERM', shutdown);
process.once('SIGINT', shutdown);
