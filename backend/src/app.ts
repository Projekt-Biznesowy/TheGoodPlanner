import Fastify, { type FastifyInstance } from 'fastify';

export interface AppDeps {}

export function buildApp(_deps: AppDeps = {}): FastifyInstance {
  const app = Fastify();

  app.get('/health', async () => ({ status: 'ok' }));

  return app;
}
