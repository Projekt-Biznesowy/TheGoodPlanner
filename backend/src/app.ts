import type { Writable } from 'node:stream';
import cors from '@fastify/cors';
import multipart from '@fastify/multipart';
import Fastify, { type FastifyInstance, type FastifyReply, type FastifyServerOptions, type LogLevel } from 'fastify';
import type { AccountsRepo } from './accounts/accounts-repo.ts';
import type { AttemptLimiter } from './accounts/attempt-limiter.ts';
import type { PasswordVerifier } from './accounts/password.ts';
import { createDispatchTracker, type DispatchTracker } from './accounts/dispatch-tracker.ts';
import type { ResendLimiter } from './accounts/resend-limiter.ts';
import {
  createStarostaCallerFacts,
  type RoleAssignmentsRepo,
} from './accounts/role-assignments-repo.ts';
import { roleAssignmentRoutes } from './accounts/role-assignment-routes.ts';
import { accountRoutes } from './accounts/routes.ts';
import { registerGuard, type CallerFactsLoader } from './auth/guard.ts';
import type { VerificationRepo } from './accounts/verification-repo.ts';
import type { Mailer } from './mail/mailer.ts';
import { loadPdfReaderConfig, type PdfReaderConfig } from './config.ts';
import { checkDatabaseConnection, type Queryable } from './db.ts';
import type { GroupsRepo } from './groups/groups-repo.ts';
import { groupRoutes } from './groups/routes.ts';
import type { PlanImportRepo } from './imports/import-repo.ts';
import { importRoutes, MAX_XLSX_UPLOAD_BYTES } from './imports/routes.ts';
import type { PlansRepo } from './plans/plan-repo.ts';
import { planRoutes } from './plans/routes.ts';
import type { SessionStore } from './session/session-store.ts';

export interface AppDeps {
  db: Queryable;
  sessionStore: SessionStore;
  accounts: AccountsRepo;
  planImports?: PlanImportRepo;
  pdfReader?: PdfReaderConfig;

  groups?: GroupsRepo;

  plans?: PlansRepo;

  mailer: Mailer;
  verification: VerificationRepo;
  verifyPassword?: PasswordVerifier;
  hashPassword?: (password: string) => Promise<string>;
  resendLimiter?: ResendLimiter;
  dispatches?: DispatchTracker;
  attemptLimiter?: AttemptLimiter;
  resetAttemptLimiter?: AttemptLimiter;
  callerFacts?: CallerFactsLoader;
  roleAssignments?: RoleAssignmentsRepo;
  corsOrigins?: readonly string[];
  logger?: boolean | { stream?: Writable; level?: LogLevel };
}

export const CENSOR = '[Redacted]';
const REDACT_KEYS = [
  'body',
  'password',
  'password_hash',
  'passwordHash',
  'token',
  'sessionToken',
  'authorization',
  'cookie',
];
const REDACT_BODY_KEYS = ['code', 'newPassword'];
export const REDACT = [
  ...REDACT_KEYS.flatMap((key) => [key, `*.${key}`, `*.*.${key}`]),
  ...REDACT_BODY_KEYS.flatMap((key) => [`body.${key}`, `*.body.${key}`, `*.*.body.${key}`]),
  'headers.authorization',
  '*.headers.authorization',
  '*.*.headers.authorization',
  'headers.cookie',
  '*.headers.cookie',
  '*.*.headers.cookie',
];

const SECRET_KEYS =
  'password|password_hash|passwordHash|newPassword|new_password|token|sessionToken|session_token|authorization|cookie';
const BEARER = /\bBearer\s+[\w\-.~+/]+=*/gi;
const ARGON2 = /\$argon2[a-z]*\$[^\s"',}]+/g;
const KEY_VALUE = new RegExp(
  String.raw`(?<![\w$])(["']?(?:${SECRET_KEYS})["']?\s*[:=]\s*)("(?:[^"\\]|\\.)*"|'[^']*'|[^\s,}"']+)`,
  'gi',
);

function scrubText(text: string): string {
  return text
    .replace(BEARER, `Bearer ${CENSOR}`)
    .replace(ARGON2, CENSOR)
    .replace(KEY_VALUE, (_m, prefix: string) => `${prefix}"${CENSOR}"`);
}

function pathOf(url: string): string {
  const query = url.indexOf('?');
  return query === -1 ? url : url.slice(0, query);
}

const MAX_CAUSE_DEPTH = 3;
const MAX_AGGREGATED = 5;

type SerializedError = {
  type: string;
  message: string;
  stack: string;
  code?: string;
  statusCode?: number;
  cause?: SerializedError;
  errors?: SerializedError[];
};

function serializeError(error: unknown, depth = 0): SerializedError {
  if (!(error instanceof Error)) {
    if (typeof error === 'string') return { type: 'string', message: scrubText(error), stack: '' };
    const type = error == null ? String(error) : ((error as object).constructor?.name ?? typeof error);
    return { type, message: 'non-Error value thrown', stack: '' };
  }
  const { code, statusCode, cause } = error as { code?: unknown; statusCode?: unknown; cause?: unknown };
  const errors = error instanceof AggregateError ? (error.errors as unknown[]) : undefined;
  const nested = depth < MAX_CAUSE_DEPTH;
  return {
    type: error.name,
    message: scrubText(error.message),
    stack: scrubText(error.stack ?? ''),
    ...(typeof code === 'string' ? { code } : {}),
    ...(typeof statusCode === 'number' ? { statusCode } : {}),
    ...(cause !== undefined && nested ? { cause: serializeError(cause, depth + 1) } : {}),
    ...(errors && nested
      ? { errors: errors.slice(0, MAX_AGGREGATED).map((item) => serializeError(item, depth + 1)) }
      : {}),
  };
}

function serializeRequest(request: { method: string; url: string; host?: string; ip?: string }) {
  return {
    method: request.method,
    url: pathOf(request.url),
    host: request.host,
    remoteAddress: request.ip,
  };
}

const SECURITY_HEADERS = {
  'x-content-type-options': 'nosniff',
  'content-security-policy': "default-src 'none'; frame-ancestors 'none'",
  'referrer-policy': 'no-referrer',
  'strict-transport-security': 'max-age=31536000',
  'cache-control': 'no-store',
} as const;

function applySecurityHeaders(reply: FastifyReply) {
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
    if (!reply.hasHeader(name)) reply.header(name, value);
  }
}

export function buildApp(deps: AppDeps): FastifyInstance {
  const loggerConfig: FastifyServerOptions['logger'] = deps.logger
    ? {
        level: (typeof deps.logger === 'object' && deps.logger.level) || 'info',
        redact: { paths: REDACT, censor: CENSOR },
        serializers: { err: (error: unknown) => serializeError(error), req: serializeRequest },
        ...(typeof deps.logger === 'object' && deps.logger.stream
          ? { stream: deps.logger.stream }
          : {}),
      }
    : false;

  const app = Fastify({
    logger: loggerConfig,
    ajv: { customOptions: { coerceTypes: false } },
    frameworkErrors: (_error, _request, reply: FastifyReply) => {
      applySecurityHeaders(reply);
      return reply.code(400).send({ error: 'invalid-input' });
    },
  });

  app.addHook('onSend', async (_request, reply) => {
    applySecurityHeaders(reply);
  });

  app.setErrorHandler((error, request, reply) => {
    const status = (error as { statusCode?: number } | null | undefined)?.statusCode;
    if (status !== undefined && status < 500) {
      request.log.warn({ code: (error as { code?: string }).code }, 'client error');
      if (status === 401) return reply.code(401).send({ error: 'unauthorized' });
      if (status === 403) return reply.code(403).send({ error: 'forbidden' });
      if (status === 429) return reply.code(429).send({ error: 'too-many-attempts' });
      return reply.code(status === 413 ? 413 : 400).send({ error: 'invalid-input' });
    }
    request.log.error({ err: error }, 'unhandled error');
    return reply.code(500).send({ error: 'internal' });
  });

  app.setNotFoundHandler((request, reply) =>
    reply.code(404).send({
      message: `Route ${request.method}:${pathOf(request.url)} not found`,
      error: 'Not Found',
      statusCode: 404,
    }),
  );

  const corsOrigins = deps.corsOrigins ?? [];
  if (corsOrigins.length > 0) {
    app.addHook('onRoute', (route) => {
      if (
        route.url === '*' &&
        route.method === 'OPTIONS' &&
        (route.schema as { hide?: boolean } | undefined)?.hide === true &&
        route.config?.access === undefined
      ) {
        route.config = { ...route.config, access: 'public' };
      }
    });
    app.register(cors, {
      origin: (origin, callback) => {
        callback(null, origin !== undefined && corsOrigins.includes(origin) ? origin : false);
      },
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
      allowedHeaders: ['authorization', 'content-type', 'if-none-match'],
      exposedHeaders: ['retry-after', 'x-plan-version', 'x-plan-hash', 'etag'],
      maxAge: 600,
      credentials: false,
    });
  }

  const callerFacts =
    deps.callerFacts ??
    (deps.roleAssignments ? createStarostaCallerFacts(deps.roleAssignments) : undefined);
  registerGuard(app, { ...deps, callerFacts });

  app.get('/health', { config: { access: 'public' } }, async (_request, reply) => {
    const ok = await checkDatabaseConnection(deps.db);
    if (!ok) {
      return reply.code(503).send({ status: 'error', database: 'unreachable' });
    }
    return reply.code(200).send({ status: 'ok', database: 'ok' });
  });
  const dispatches = deps.dispatches ?? createDispatchTracker();
  app.addHook('onClose', async () => {
    await dispatches.settled();
  });
  accountRoutes(app, { ...deps, dispatches });
  if (deps.roleAssignments) roleAssignmentRoutes(app, deps.roleAssignments);
  if (deps.planImports) {
    app.register(multipart, {
      limits: {
        fileSize: MAX_XLSX_UPLOAD_BYTES,
        files: 1,
        fields: 10,
      },
    });
    importRoutes(app, { planImports: deps.planImports, pdfReader: deps.pdfReader ?? loadPdfReaderConfig() });
  }

  if (deps.groups) {
    groupRoutes(app, { groups: deps.groups });
  }
  if (deps.plans) {
    planRoutes(app, { plans: deps.plans });
  }

  return app;
}
