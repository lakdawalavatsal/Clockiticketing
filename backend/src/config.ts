export interface ServerConfig {
  port: number;
  databasePath: string;
  jwtSecret: string;
  corsOrigins: string[];
}

export function parseCorsOrigins(rawOrigins: string | undefined): string[] {
  if (!rawOrigins) {
    return [];
  }

  return rawOrigins
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter((origin) => origin.length > 0);
}

export function loadServerConfig(env: NodeJS.ProcessEnv = process.env): ServerConfig {
  const rawPort = env.PORT?.trim();
  const port = rawPort ? Number(rawPort) : 4000;
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('PORT environment variable must be a valid port number');
  }

  const databasePath = env.DATABASE_PATH?.trim() || './data/dev.sqlite';
  const jwtSecret = env.JWT_SECRET?.trim();
  if (!jwtSecret) {
    throw new Error('JWT_SECRET environment variable is required');
  }

  return {
    port,
    databasePath,
    jwtSecret,
    corsOrigins: parseCorsOrigins(env.CORS_ORIGIN),
  };
}
