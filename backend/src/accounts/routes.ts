import type { FastifyBaseLogger, FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { Principal } from '../auth/guard.ts';
import { normalizeEmail, parseEmail, type ParsedEmail } from './email-domains.ts';
import { effectiveRole } from './effective-role.ts';
import { getDummyHash, hashPassword as defaultHashPassword, verifyPassword as defaultVerifyPassword } from './password.ts';
import { MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from './password-limits.ts';
import { createAttemptLimiter } from './attempt-limiter.ts';
import { RESEND_COOLDOWN_SECONDS, createResendLimiter, type ResendDecision } from './resend-limiter.ts';
import { buildCodeEmail } from '../mail/code-email.ts';
import { CODE_TTL_MS } from './verification-code.ts';
import type { AppDeps } from '../app.ts';
import type { DispatchTracker } from './dispatch-tracker.ts';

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

const verifyEmailSchema = {
  body: {
    type: 'object',
    required: ['email', 'code', 'password'],
    additionalProperties: false,
    properties: {
      email: { type: 'string', minLength: 1, maxLength: MAX_EMAIL_LENGTH },
      code: { type: 'string', minLength: 1, maxLength: 16 },
      password: { type: 'string', minLength: 1, maxLength: MAX_PASSWORD_LENGTH },
    },
  },
} as const;

const resendCodeSchema = {
  body: {
    type: 'object',
    required: ['email', 'purpose'],
    additionalProperties: false,
    properties: {
      email: { type: 'string', minLength: 1, maxLength: MAX_EMAIL_LENGTH },
      purpose: { type: 'string', enum: ['email-verify', 'password-reset'] },
    },
  },
} as const;

const passwordResetRequestSchema = {
  body: {
    type: 'object',
    required: ['email'],
    additionalProperties: false,
    properties: {
      email: { type: 'string', minLength: 1, maxLength: MAX_EMAIL_LENGTH },
    },
  },
} as const;

const passwordResetConfirmSchema = {
  body: {
    type: 'object',
    required: ['email', 'code', 'newPassword'],
    additionalProperties: false,
    properties: {
      email: { type: 'string', minLength: 1, maxLength: MAX_EMAIL_LENGTH },
      code: { type: 'string', minLength: 1, maxLength: 16 },
      newPassword: { type: 'string', minLength: MIN_PASSWORD_LENGTH, maxLength: MAX_PASSWORD_LENGTH },
    },
  },
} as const;

export type AccountRouteDeps = Pick<
  AppDeps,
  | 'accounts'
  | 'sessionStore'
  | 'verifyPassword'
  | 'hashPassword'
  | 'attemptLimiter'
  | 'resetAttemptLimiter'
  | 'resendLimiter'
  | 'mailer'
  | 'verification'
> & { dispatches: DispatchTracker };

type CodeRequestPurpose = 'email-verify' | 'password-reset';

function resendRefused(reply: FastifyReply, decision: Extract<ResendDecision, { allowed: false }>) {
  return reply
    .code(429)
    .header('retry-after', String(decision.retryAfterSeconds))
    .send({ error: 'resend-cooldown', retryAfterSeconds: decision.retryAfterSeconds });
}

export function accountRoutes(
  app: FastifyInstance,
  {
    accounts,
    sessionStore,
    mailer,
    verification,
    verifyPassword = defaultVerifyPassword,
    hashPassword = defaultHashPassword,
    attemptLimiter = createAttemptLimiter(),
    resetAttemptLimiter = createAttemptLimiter(),
    resendLimiter = createResendLimiter(),
    dispatches,
  }: AccountRouteDeps,
): void {
  function dispatchCode(
    reply: FastifyReply,
    { email, purpose, ip, log }: { email: ParsedEmail; purpose: CodeRequestPurpose; ip: string; log: FastifyBaseLogger },
  ): FastifyReply {
    const decision = resendLimiter.attempt(email.email, purpose, ip);
    if (!decision.allowed) return resendRefused(reply, decision);
    const accepted = dispatches.run(async () => {
      try {
        const account = await accounts.findByPkEmail(email);
        if (!account || (purpose === 'email-verify' && account.verifiedAt)) return;
        const template = purpose === 'email-verify' ? 'email_verify' : 'password_reset';
        await accounts.inTransaction(async (client) => {
          const { code } = await verification.issue(account.id, purpose, client);
          await mailer.send({ to: email.email, ...buildCodeEmail(template, code) });
        });
      } catch (error) {
        const code = (error as { code?: unknown } | null)?.code;
        log.error({ purpose, code: typeof code === 'string' ? code : undefined }, 'code dispatch failed');
      }
    });
    if (!accepted) log.warn({ purpose }, 'code dispatch dropped');
    return reply.code(200).send({
      email: email.email,
      expiresInSeconds: CODE_TTL_MS / 1000,
      resendAfterSeconds: RESEND_COOLDOWN_SECONDS,
    });
  }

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
        const account = parsed ? await accounts.findByPkEmail(parsed) : undefined;
        const storedHash = account ? account.passwordHash : await getDummyHash();
        const passwordOk = await verifyPassword({ storedHash, password: request.body.password });
        if (!account || !passwordOk) {
          return reply.code(401).send({ error: 'invalid-credentials' });
        }
        if (!account.verifiedAt) {
          attemptLimiter.release(email, ip);
          return reply.code(403).send({ error: 'unverified' });
        }
        const token = await sessionStore.issue(account.id, { passwordHash: storedHash });
        if (!token) return reply.code(401).send({ error: 'invalid-credentials' });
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
      const decision = resendLimiter.attempt(parsed.email, 'email-verify', request.ip, 'sign-up');
      if (!decision.allowed) return resendRefused(reply, decision);
      const baseRole = await accounts.findDomainRole(parsed.domain);
      if (!baseRole) return reply.code(400).send({ error: 'unsupported-domain' });
      const passwordHash = await hashPassword(request.body.password);
      const result = await accounts.registerPending(
        { email: parsed.email, passwordHash, baseRole },
        async (id, client) => {
          const { code } = await verification.issue(id, 'email-verify', client);
          await mailer.send({ to: parsed.email, ...buildCodeEmail('email_verify', code) });
        },
      );
      if (!result.ok) return reply.code(409).send({ error: result.error });
      return reply.code(201).send({
        status: 'pending-verification',
        email: parsed.email,
        role: baseRole,
        expiresInSeconds: CODE_TTL_MS / 1000,
        resendAfterSeconds: RESEND_COOLDOWN_SECONDS,
      });
    },
  );

  app.post<{ Body: { email: string; purpose: 'email-verify' | 'password-reset' } }>(
    '/auth/resend-code',
    { schema: resendCodeSchema, config: { access: 'public' } },
    async (request, reply) => {
      const parsed = parseEmail(request.body.email);
      if (!parsed) return reply.code(400).send({ error: 'invalid-input' });
      return dispatchCode(reply, { email: parsed, purpose: request.body.purpose, ip: request.ip, log: request.log });
    },
  );

  app.post<{ Body: { email: string } }>(
    '/auth/password-reset/request',
    { schema: passwordResetRequestSchema, config: { access: 'public' } },
    async (request, reply) => {
      const parsed = parseEmail(request.body.email);
      if (!parsed) return reply.code(400).send({ error: 'invalid-input' });
      return dispatchCode(reply, { email: parsed, purpose: 'password-reset', ip: request.ip, log: request.log });
    },
  );

  app.post<{ Body: { email: string; code: string; password: string } }>(
    '/auth/verify-email',
    { schema: verifyEmailSchema, config: { access: 'public' } },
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
      let released = false;
      try {
        const parsed = parseEmail(email);
        const found = parsed ? await accounts.findByPkEmail(parsed) : undefined;
        const account = found && !found.verifiedAt ? found : undefined;
        const storedHash = account ? account.passwordHash : await getDummyHash();
        const passwordOk = await verifyPassword({ storedHash, password: request.body.password });
        if (!account || !passwordOk) {
          return reply.code(400).send({ error: 'invalid-code' });
        }
        const result = await accounts.verifyPendingEmail(account.id, storedHash, (client) =>
          verification.attempt(account.id, 'email-verify', request.body.code, client),
        );
        attemptLimiter.release(email, ip);
        released = true;
        if (result !== 'ok') return reply.code(400).send({ error: result });
        attemptLimiter.reset(email);
        const token = await sessionStore.issue(account.id, { passwordHash: storedHash });
        if (!token) return reply.code(400).send({ error: 'invalid-code' });
        const role = effectiveRole(account.baseRole, account.assignmentRoles);
        return reply.code(200).send({ token, user: { id: account.id, email: account.email, role } });
      } catch (error) {
        if (!released) attemptLimiter.release(email, ip);
        throw error;
      }
    },
  );

  app.post<{ Body: { email: string; code: string; newPassword: string } }>(
    '/auth/password-reset/confirm',
    { schema: passwordResetConfirmSchema, config: { access: 'public' } },
    async (request, reply) => {
      const email = normalizeEmail(request.body.email);
      if (!email) return reply.code(400).send({ error: 'invalid-input' });
      const ip = request.ip;
      const decision = resetAttemptLimiter.attempt(email, ip);
      if (!decision.allowed) {
        return reply
          .code(429)
          .header('retry-after', String(decision.retryAfterSeconds))
          .send({ error: 'too-many-attempts' });
      }
      try {
        const newHash = await hashPassword(request.body.newPassword);
        const parsed = parseEmail(email);
        const account = parsed ? await accounts.findByPkEmail(parsed) : undefined;
        if (!account) return reply.code(400).send({ error: 'invalid-code' });
        const result = await accounts.resetPassword(
          account.id,
          newHash,
          async (client) => {
            const checked = await verification.attempt(account.id, 'password-reset', request.body.code, client);
            if (checked === 'ok') await verification.invalidateLive(account.id, 'email-verify', client);
            return checked;
          },
          (client) => sessionStore.revokeAll(account.id, client),
        );
        if (result !== 'ok') return reply.code(400).send({ error: result });
        resetAttemptLimiter.reset(email);
        resetAttemptLimiter.releaseIp(ip);
        attemptLimiter.reset(email);
        return reply.code(200).send({ ok: true });
      } catch (error) {
        resetAttemptLimiter.release(email, ip);
        throw error;
      }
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
