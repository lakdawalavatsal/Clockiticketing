import 'dotenv/config';
import { createDatabase } from './db';
import { seedAdmin } from './seedAdmin';

export async function runSeedAdminCli(env: NodeJS.ProcessEnv = process.env): Promise<void> {
  const email = env.ADMIN_EMAIL?.trim() ?? '';
  const password = env.ADMIN_PASSWORD ?? '';
  const name = env.ADMIN_NAME?.trim() || 'Admin';

  if (!email || password.trim().length === 0) {
    throw new Error('ADMIN_EMAIL and ADMIN_PASSWORD environment variables are required');
  }

  const databasePath = env.DATABASE_PATH?.trim() || './data/dev.sqlite';
  const db = createDatabase(databasePath);

  try {
    const result = await seedAdmin(db, { name, email, password });
    if (result.status === 'created') {
      console.log(`Admin user created (id: ${result.userId})`);
    } else {
      console.log(`Admin user already exists (id: ${result.userId})`);
    }
  } finally {
    db.close();
  }
}

runSeedAdminCli().catch((error) => {
  console.error(error instanceof Error ? error.message : 'Failed to seed admin user');
  process.exitCode = 1;
});
