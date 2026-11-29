import argon2 from 'argon2';
import Fastify, { type FastifyInstance, type FastifyReply, type FastifyRequest } from 'fastify';
import type pg from 'pg';

export interface AuthContext {
  userId: string;
  roles: string[];
}

export interface SessionStrategy {
  issue(userId: string): Promise<string>;
  authenticate(token: string): Promise<AuthContext | null>;
  revoke(token: string): Promise<void>;
}

declare module 'fastify' {
  interface FastifyRequest {
    auth?: AuthContext;
  }
}

const DUMMY_HASH = argon2.hash('dummy-password-for-timing', { type: argon2.argon2id });

function bearerToken(req: FastifyRequest): string | null {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) return null;
  return header.slice(7) || null;
}

export function buildApp(pool: pg.Pool, sessions: SessionStrategy): FastifyInstance {
  const app = Fastify({ logger: false });

  const requireRole = (role: string) => async (req: FastifyRequest, reply: FastifyReply) => {
    const token = bearerToken(req);
    const auth = token ? await sessions.authenticate(token) : null;
    if (!auth) return reply.code(401).send({ error: 'unauthenticated' });
    if (!auth.roles.includes(role)) return reply.code(403).send({ error: 'forbidden' });
    req.auth = auth;
  };

  app.post<{ Body: { email: string; password: string } }>(
    '/login',
    {
      schema: {
        body: {
          type: 'object',
          required: ['email', 'password'],
          additionalProperties: false,
          properties: {
            email: { type: 'string', minLength: 1, maxLength: 320 },
            password: { type: 'string', minLength: 1, maxLength: 1024 },
          },
        },
      },
    },
    async (req, reply) => {
      const { rows } = await pool.query<{ id: string; password_hash: string }>(
        'SELECT id, password_hash FROM app_user WHERE email = $1',
        [req.body.email.toLowerCase()],
      );
      const user = rows[0];
      const hash = user ? user.password_hash : await DUMMY_HASH;
      const ok = await argon2.verify(hash, req.body.password);
      if (!user || !ok) return reply.code(401).send({ error: 'invalid-credentials' });
      const token = await sessions.issue(user.id);
      const roles = await pool.query<{ role: string }>(
        'SELECT role FROM role_assignment WHERE user_id = $1 AND active',
        [user.id],
      );
      return { token, roles: roles.rows.map((r) => r.role) };
    },
  );

  app.post('/logout', async (req, reply) => {
    const token = bearerToken(req);
    if (token) await sessions.revoke(token);
    return reply.code(204).send();
  });

  app.get('/admin/ping', { preHandler: requireRole('admin') }, async () => ({ ok: true }));

  return app;
}
