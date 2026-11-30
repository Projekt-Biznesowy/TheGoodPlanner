import type { Writable } from 'node:stream';
import Fastify, { type FastifyInstance } from 'fastify';
import type { AccountsRepo } from './accounts/accounts-repo.ts';
import type { AttemptLimiter } from './accounts/attempt-limiter.ts';
import type { PasswordVerifier } from './accounts/password.ts';
import { accountRoutes } from './accounts/routes.ts';
import { registerGuard } from './auth/guard.ts';
import { checkDatabaseConnection, type Queryable } from './db.ts';
import type { SessionStore } from './session/session-store.ts';

export interface AppDeps {
  db: Queryable;
  sessionStore: SessionStore;
  accounts: AccountsRepo;
  verifyPassword?: PasswordVerifier;
  attemptLimiter?: AttemptLimiter;
  logger?: boolean | { stream?: Writable };
}

const REDACT = [
  'req.body',
  'body',
  'err.body',
  'req.headers.authorization',
  '*.password',
  '*.*.password',
  '*.password_hash',
  '*.*.password_hash',
];

export function buildApp(deps: AppDeps): FastifyInstance {
  const loggerConfig = deps.logger
    ? {
        level: 'info',
        redact: REDACT,
        ...(typeof deps.logger === 'object' && deps.logger.stream
          ? { stream: deps.logger.stream }
          : {}),
      }
    : false;

  const app = Fastify({
    logger: loggerConfig,
    ajv: { customOptions: { coerceTypes: false } },
  });

  app.setErrorHandler((error, request, reply) => {
    const status = (error as { statusCode?: number }).statusCode;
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

  registerGuard(app, deps);

  app.get('/health', { config: { access: 'public' } }, async (_request, reply) => {
    const ok = await checkDatabaseConnection(deps.db);
    if (!ok) {
      return reply.code(503).send({ status: 'error', database: 'unreachable' });
    }
    return reply.code(200).send({ status: 'ok', database: 'ok' });
  });
  accountRoutes(app, deps);

  return app;
}
