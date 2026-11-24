import { buildApp } from './app.ts';
import { loadConfig } from './config.ts';
import type { SessionStore } from './session/session-store.ts';

const notWiredYet = async (): Promise<never> => {
  throw new Error('SessionStore is not configured');
};
const placeholderSessionStore: SessionStore = {
  issue: notWiredYet,
  resolve: notWiredYet,
  revoke: notWiredYet,
};

const config = loadConfig();
const app = buildApp({ sessionStore: placeholderSessionStore });

await app.listen({ port: config.port, host: '0.0.0.0' });
