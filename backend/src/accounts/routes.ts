import type { FastifyInstance } from 'fastify';
import type { AccountsRepo } from './accounts-repo.ts';
import { normalizeEmail, roleForEmail } from './email-domains.ts';
import { hashPassword } from './password.ts';

const MIN_PASSWORD_LENGTH = 10;
const MAX_PASSWORD_LENGTH = 256;
const MAX_EMAIL_LENGTH = 254;

const signUpSchema = {
  body: {
    type: 'object',
    required: ['email', 'password'],
    properties: {
      email: { type: 'string', maxLength: MAX_EMAIL_LENGTH },
      password: { type: 'string', minLength: MIN_PASSWORD_LENGTH, maxLength: MAX_PASSWORD_LENGTH },
    },
  },
} as const;

export function accountRoutes(app: FastifyInstance, accounts: AccountsRepo): void {
  app.post<{ Body: { email: string; password: string } }>(
    '/auth/sign-up',
    { schema: signUpSchema },
    async (request, reply) => {
      const email = normalizeEmail(request.body.email);
      const baseRole = roleForEmail(email);
      if (!baseRole) return reply.code(400).send({ error: 'invalid-input' });
      const passwordHash = await hashPassword(request.body.password);
      const result = await accounts.createAccount({ email, passwordHash, baseRole });
      if (!result.ok) return reply.code(409).send({ error: result.error });
      return reply.code(201).send({ id: result.id, email, role: baseRole, verified: false });
    },
  );
}
