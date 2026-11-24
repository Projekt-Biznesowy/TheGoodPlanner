import Fastify, { type FastifyInstance } from 'fastify';
import type { SessionStore } from './session/session-store.ts';

export interface AppDeps {
  sessionStore: SessionStore;
}

export function buildApp(_deps: AppDeps): FastifyInstance {
  const app = Fastify();

  app.get('/health', async () => ({ status: 'ok' }));

  return app;
}
