import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { Principal } from '../auth/guard.ts';
import { normalizeEmail, parseEmail } from './email-domains.ts';
import { effectiveRole } from './effective-role.ts';
import { getDummyHash, hashPassword, verifyPassword as defaultVerifyPassword } from './password.ts';
import { createAttemptLimiter } from './attempt-limiter.ts';
import type { AppDeps } from '../app.ts';

const MIN_PASSWORD_LENGTH = 10;
const MAX_PASSWORD_LENGTH = 256;
const MAX_EMAIL_LENGTH = 254;
const ANY_ROLE = ['student', 'starosta', 'lecturer', 'admin'] as const;

const signUpSchema = {
  body: {
    type: 'object',
    required: ['email', 'password'],
    additionalProperties: false,
    properties: {
      email: { type: 'string', maxLength: MAX_EMAIL_LENGTH },
      password: { type: 'string', minLength: MIN_PASSWORD_LENGTH, maxLength: MAX_PASSWORD_LENGTH },
    },
  },
} as const;

const signInSchema = {
  body: {
    type: 'object',
    required: ['email', 'password'],
    additionalProperties: false,
    properties: {
      email: { type: 'string', minLength: 1, maxLength: MAX_EMAIL_LENGTH },
      password: { type: 'string', minLength: 1, maxLength: MAX_PASSWORD_LENGTH },
    },
  },
} as const;

export type AccountRouteDeps = Pick<AppDeps, 'accounts' | 'sessionStore' | 'verifyPassword' | 'attemptLimiter'>;

export function accountRoutes(
  app: FastifyInstance,
  { accounts, sessionStore, verifyPassword = defaultVerifyPassword, attemptLimiter = createAttemptLimiter() }: AccountRouteDeps,
): void {
  app.post<{ Body: { email: string; password: string } }>(
    '/auth/sign-in',
    { schema: signInSchema, config: { access: 'public' } },
    async (request, reply) => {
      const email = normalizeEmail(request.body.email);
      if (!email) return reply.code(400).send({ error: 'invalid-input' });
      const ip = request.ip;
      const decision = attemptLimiter.attempt(email, ip);
      if (!decision.allowed) {
        return reply
          .code(429)
          .header('retry-after', String(decision.retryAfterSeconds))
          .send({ error: 'too-many-attempts' });
      }
      try {
        const parsed = parseEmail(email);
        const domainRole = parsed ? await accounts.findDomainRole(parsed.domain) : undefined;
        const account = parsed && domainRole ? await accounts.findByEmail(parsed.email) : undefined;
        const storedHash = account ? account.passwordHash : await getDummyHash();
        const passwordOk = await verifyPassword({ storedHash, password: request.body.password });
        if (!account || !passwordOk) {
          return reply.code(401).send({ error: 'invalid-credentials' });
        }
        if (!account.verifiedAt) {
          attemptLimiter.release(email, ip);
          return reply.code(403).send({ error: 'unverified' });
        }
        const token = await sessionStore.issue(account.id);
        const role = effectiveRole(account.baseRole, account.assignmentRoles);
        attemptLimiter.reset(email);
        attemptLimiter.releaseIp(ip);
        return reply.code(200).send({ token, user: { id: account.id, email: account.email, role } });
      } catch (error) {
        attemptLimiter.release(email, ip);
        throw error;
      }
    },
  );

  app.post<{ Body: { email: string; password: string } }>(
    '/auth/sign-up',
    { schema: signUpSchema, config: { access: 'public' } },
    async (request, reply) => {
      const parsed = parseEmail(request.body.email);
      if (!parsed) return reply.code(400).send({ error: 'invalid-input' });
      const baseRole = await accounts.findDomainRole(parsed.domain);
      if (!baseRole) return reply.code(400).send({ error: 'invalid-input' });
      const passwordHash = await hashPassword(request.body.password);
      const result = await accounts.createAccount({ email: parsed.email, passwordHash, baseRole });
      if (!result.ok) return reply.code(409).send({ error: result.error });
      return reply.code(201).send({ id: result.id, email: parsed.email, role: baseRole, verified: false });
    },
  );

  app.get('/auth/me', { config: { access: ANY_ROLE } }, async (request) => {
    const { id, email, role } = signedIn(request).principal;
    return { id, email, role };
  });

  app.post('/auth/sign-out', { config: { access: ANY_ROLE } }, async (request, reply) => {
    await sessionStore.revoke(signedIn(request).token);
    return reply.code(204).send();
  });

  app.post('/auth/sign-out-all', { config: { access: ANY_ROLE } }, async (request, reply) => {
    await sessionStore.revokeAll(signedIn(request).principal.id);
    return reply.code(204).send();
  });

  app.post<{ Params: { id: string } }>(
    '/admin/users/:id/sign-out',
    { config: { access: ['admin'] } },
    async (request, reply) => {
      const account = await accounts.findPrincipalById(request.params.id);
      if (!account) return reply.code(404).send({ error: 'not-found' });
      await sessionStore.revokeAll(account.id);
      return reply.code(204).send();
    },
  );
}

function signedIn({ principal, sessionToken }: FastifyRequest): { principal: Principal; token: string } {
  if (!principal || !sessionToken) throw Object.assign(new Error('unauthorized'), { statusCode: 401 });
  return { principal, token: sessionToken };
}
