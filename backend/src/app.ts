import type { Writable } from 'node:stream';
import Fastify, { type FastifyInstance } from 'fastify';
import type { AccountsRepo } from './accounts/accounts-repo.ts';
import type { AttemptLimiter } from './accounts/attempt-limiter.ts';
import type { PasswordVerifier } from './accounts/password.ts';
import { accountRoutes } from './accounts/routes.ts';
import { registerGuard } from './auth/guard.ts';
import type { SessionStore } from './session/session-store.ts';

export interface AppDeps {
  sessionStore: SessionStore;
  accounts: AccountsRepo;
  verifyPassword?: PasswordVerifier;
  attemptLimiter?: AttemptLimiter;
  logger?: false | { stream?: Writable };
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
  const logger = deps.logger ?? false;
  const app = Fastify({
    logger: logger
      ? { level: 'info', redact: REDACT, ...(logger.stream ? { stream: logger.stream } : {}) }
      : false,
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

  app.get('/health', { config: { access: 'public' } }, async () => ({ status: 'ok' }));
  accountRoutes(app, deps);

  return app;
}
