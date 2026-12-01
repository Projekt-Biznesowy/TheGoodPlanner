export interface Config {
  port: number;
  databaseUrl: string;
  corsOrigins: string[];
}

const PG_COMPAT_VARS = ['PGHOST', 'PGPORT', 'PGUSER', 'PGPASSWORD', 'PGDATABASE'] as const;

function parsePort(name: string, rawValue: string): number {
  const trimmed = rawValue.trim();
  if (!/^\d+$/.test(trimmed)) {
    throw new Error(`${name} must be a valid port number (1-65535)`);
  }
  const port = Number(trimmed);
  if (port < 1 || port > 65535) {
    throw new Error(`${name} must be a valid port number (1-65535)`);
  }
  return port;
}

function validateDatabaseUrl(name: string, rawUrl: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error(`${name} must be a valid PostgreSQL connection URL`);
  }

  if (parsed.protocol !== 'postgres:' && parsed.protocol !== 'postgresql:') {
    throw new Error(`${name} must use the postgres:// or postgresql:// scheme`);
  }
  if (!parsed.hostname) {
    throw new Error(`${name} must include a database host`);
  }
  if (parsed.port) {
    parsePort(`${name} port`, parsed.port);
  }
  const dbName = parsed.pathname.replace(/^\/+/, '');
  if (!dbName) {
    throw new Error(`${name} must include a database name`);
  }
  return parsed;
}

function buildUrlFromPgVars(env: NodeJS.ProcessEnv): string | null {
  const present = PG_COMPAT_VARS.filter((name) => Boolean(env[name]?.trim()));
  if (present.length === 0) {
    return null;
  }

  const missing = PG_COMPAT_VARS.filter((name) => !env[name]?.trim());
  if (missing.length > 0) {
    throw new Error(`Missing environment variables: ${missing.join(', ')}`);
  }

  const host = env.PGHOST!.trim();
  const port = parsePort('PGPORT', env.PGPORT!);
  const user = env.PGUSER!.trim();
  const password = env.PGPASSWORD!;
  const database = env.PGDATABASE!.trim();

  const url = new URL('postgresql://localhost');
  url.hostname = host;
  url.port = String(port);
  url.username = user;
  url.password = password;
  url.pathname = `/${encodeURIComponent(database)}`;
  return url.toString();
}

function resolveDatabaseUrl(env: NodeJS.ProcessEnv): string {
  const rawDatabaseUrl = env.DATABASE_URL?.trim();
  if (rawDatabaseUrl) {
    validateDatabaseUrl('DATABASE_URL', rawDatabaseUrl);
    return rawDatabaseUrl;
  }

  const pgUrl = buildUrlFromPgVars(env);
  if (pgUrl) {
    return pgUrl;
  }

  throw new Error(
    'Missing required environment variable: DATABASE_URL (or PGHOST, PGPORT, PGUSER, PGPASSWORD, PGDATABASE)',
  );
}

function databaseTargetKey(url: URL): string {
  const port = url.port || '5432';
  const dbName = decodeURIComponent(url.pathname.replace(/^\/+/, ''));
  return `${url.hostname.toLowerCase()}:${port}/${dbName}`;
}

function parseCorsOrigins(rawValue: string | undefined): string[] {
  const entries = (rawValue ?? '')
    .split(',')
    .map((entry) => entry.trim())
    .filter((entry) => entry !== '');
  const origins = entries.map((entry) => {
    if (entry.includes('*')) {
      throw new Error('CORS_ORIGINS must list exact origins; wildcards are not allowed');
    }
    let parsed: URL;
    try {
      parsed = new URL(entry);
    } catch {
      throw new Error(`CORS_ORIGINS entry is not a valid origin: ${entry}`);
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      throw new Error(`CORS_ORIGINS entry must use http or https: ${entry}`);
    }
    if (parsed.origin !== entry) {
      if (entry.startsWith(`${parsed.origin}/`) || entry.includes('?') || entry.includes('#')) {
        throw new Error(
          `CORS_ORIGINS entry must be scheme://host[:port] with no path, query or trailing slash: ${entry}`,
        );
      }
      throw new Error(`CORS_ORIGINS entry is not in normalized form: ${entry} (did you mean ${parsed.origin}?)`);
    }
    return parsed.origin;
  });
  return [...new Set(origins)];
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const rawPort = env.PORT?.trim();
  const port = rawPort ? parsePort('PORT', rawPort) : 3000;
  const databaseUrl = resolveDatabaseUrl(env);
  const corsOrigins = parseCorsOrigins(env.CORS_ORIGINS);
  return { port, databaseUrl, corsOrigins };
}

export function loadTestDatabaseUrl(env: NodeJS.ProcessEnv = process.env): string {
  const rawTestUrl = env.TEST_DATABASE_URL?.trim();
  if (!rawTestUrl) {
    throw new Error('Missing required environment variable: TEST_DATABASE_URL');
  }

  const parsedTestUrl = validateDatabaseUrl('TEST_DATABASE_URL', rawTestUrl);

  const rawPrimaryUrl = env.DATABASE_URL?.trim();
  if (rawPrimaryUrl) {
    const parsedPrimaryUrl = validateDatabaseUrl('DATABASE_URL', rawPrimaryUrl);
    if (databaseTargetKey(parsedTestUrl) === databaseTargetKey(parsedPrimaryUrl)) {
      throw new Error('TEST_DATABASE_URL must point to a different database than DATABASE_URL');
    }
  } else {
    const pgUrl = buildUrlFromPgVars(env);
    if (pgUrl && databaseTargetKey(parsedTestUrl) === databaseTargetKey(new URL(pgUrl))) {
      throw new Error('TEST_DATABASE_URL must point to a different database than PG* configuration');
    }
  }

  return rawTestUrl;
}
