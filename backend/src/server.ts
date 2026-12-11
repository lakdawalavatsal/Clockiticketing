import 'dotenv/config';
import { createApp } from './app';
import { createDatabase } from './db';

const port = Number(process.env.PORT ?? 4000);
const databasePath = process.env.DATABASE_PATH ?? './data/dev.sqlite';
const jwtSecret = process.env.JWT_SECRET;

if (!jwtSecret) {
  throw new Error('JWT_SECRET environment variable is required');
}

const db = createDatabase(databasePath);
const app = createApp(db, { jwtSecret });

app.listen(port, () => {
  console.log(`Server listening on http://localhost:${port}`);
});
