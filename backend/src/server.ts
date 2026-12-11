import 'dotenv/config';
import { createApp } from './app';
import { createDatabase } from './db';

const port = Number(process.env.PORT ?? 4000);
const databasePath = process.env.DATABASE_PATH ?? './data/dev.sqlite';

const db = createDatabase(databasePath);
const app = createApp(db);

app.listen(port, () => {
  console.log(`Server listening on http://localhost:${port}`);
});
