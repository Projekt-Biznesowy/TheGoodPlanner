import { existsSync } from 'node:fs';
import path from 'node:path';
import { isIPv4, isIPv6 } from 'node:net';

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

export function loadCodeHmacKey(env: NodeJS.ProcessEnv = process.env): Buffer {
  const raw = env.CODE_HMAC_KEY?.trim();
  if (!raw) {
    throw new Error('Missing required environment variable: CODE_HMAC_KEY');
  }
  if (!/^[0-9a-fA-F]{64}$/.test(raw)) {
    throw new Error('CODE_HMAC_KEY must be 64 hex characters (32 bytes)');
  }
  return Buffer.from(raw, 'hex');
}

export interface MailConfig {
  smtpUrl: string;
  from: string;
  requireTls: boolean;
}

function isLoopbackOrUnspecifiedV4(address: string): boolean {
  return address === '0.0.0.0' || address.startsWith('127.');
}

function isLocalSmtpHost(rawHost: string): boolean {
  let host = rawHost.toLowerCase().replace(/^\[|\]$/g, '');
  if (host.endsWith('.')) host = host.slice(0, -1);
  try {
    host = new URL(`http://${host.includes(':') ? `[${host}]` : host}`).hostname;
  } catch {
    return false;
  }
  host = host.replace(/^\[|\]$/g, '');
  if (host === 'localhost' || host.endsWith('.localhost') || host === 'mailpit') return true;
  if (isIPv4(host)) return isLoopbackOrUnspecifiedV4(host);
  if (!isIPv6(host)) return false;
  if (host === '::' || host === '::1') return true;
  const dotted = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(host);
  if (dotted) return isLoopbackOrUnspecifiedV4(dotted[1]!);
  const hex = /^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(host);
  if (hex) {
    const high = parseInt(hex[1]!, 16);
    const low = parseInt(hex[2]!, 16);
    return isLoopbackOrUnspecifiedV4(`${high >> 8}.${high & 255}.${low >> 8}.${low & 255}`);
  }
  return false;
}

export function loadMailConfig(env: NodeJS.ProcessEnv = process.env): MailConfig {
  const smtpUrl = env.SMTP_URL?.trim();
  if (!smtpUrl) {
    throw new Error('Missing required environment variable: SMTP_URL');
  }
  const from = env.MAIL_FROM?.trim();
  if (!from) {
    throw new Error('Missing required environment variable: MAIL_FROM');
  }
  if (/[\r\n]/.test(from)) {
    throw new Error('MAIL_FROM must be a single line');
  }

  let parsed: URL;
  try {
    parsed = new URL(smtpUrl);
  } catch {
    throw new Error('SMTP_URL must be a valid smtp:// or smtps:// URL');
  }
  if (parsed.protocol !== 'smtp:' && parsed.protocol !== 'smtps:') {
    throw new Error('SMTP_URL must use the smtp:// or smtps:// scheme');
  }
  if (parsed.search !== '' || parsed.hash !== '') {
    throw new Error('SMTP_URL must not contain a query string or fragment');
  }
  const host = parsed.hostname;
  if (!host) {
    throw new Error('SMTP_URL must include a host');
  }
  if (parsed.port) {
    parsePort('SMTP_URL port', parsed.port);
  }
  if (env.NODE_ENV === 'production' && isLocalSmtpHost(host)) {
    throw new Error('SMTP_URL must not point to a local or development mail host when NODE_ENV=production');
  }
  const requireTls = env.NODE_ENV === 'production' && parsed.protocol === 'smtp:';
  return { smtpUrl, from, requireTls };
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

export interface PdfReaderConfig {
  pythonPath: string;
  timeoutMs: number;
}

const DEFAULT_PDF_READER_TIMEOUT_MS = 20_000;
const MAX_PDF_READER_TIMEOUT_MS = 300_000;

export function defaultPdfReaderPython(platform: NodeJS.Platform = process.platform): string {
  const venvPython = platform === 'win32' ? ['Scripts', 'python.exe'] : ['bin', 'python'];
  return path.resolve(import.meta.dirname, '..', 'pdf-reader', '.venv', ...venvPython);
}

export function loadPdfReaderConfig(env: NodeJS.ProcessEnv = process.env): PdfReaderConfig {
  const pythonPath = env.PDF_READER_PYTHON?.trim() || defaultPdfReaderPython();
  const rawTimeout = env.PDF_READER_TIMEOUT_MS?.trim();
  if (!rawTimeout) {
    return { pythonPath, timeoutMs: DEFAULT_PDF_READER_TIMEOUT_MS };
  }
  const timeoutMs = /^\d+$/.test(rawTimeout) ? Number(rawTimeout) : 0;
  if (timeoutMs < 1 || timeoutMs > MAX_PDF_READER_TIMEOUT_MS) {
    throw new Error(`PDF_READER_TIMEOUT_MS must be a whole number of milliseconds (1-${MAX_PDF_READER_TIMEOUT_MS})`);
  }
  return { pythonPath, timeoutMs };
}

export function pdfReaderStartupWarning(
  config: PdfReaderConfig,
  exists: (file: string) => boolean = existsSync,
): string | null {
  if (exists(config.pythonPath)) return null;
  return `PDF reader interpreter not found at ${config.pythonPath}: POST /imports/pdf will answer 500 until PDF_READER_PYTHON or backend/pdf-reader/.venv is fixed`;
}
