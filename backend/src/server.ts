import { createAccountsRepo } from './accounts/accounts-repo.ts';
import { getDummyHash } from './accounts/password.ts';
import { buildApp } from './app.ts';
import { loadConfig } from './config.ts';
import { createPool } from './db.ts';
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
const pool = createPool(config.db);
const app = buildApp({
  sessionStore: placeholderSessionStore,
  accounts: createAccountsRepo(pool),
  logger: {},
});

pool.on('error', (error) => {
  app.log.error({ code: (error as { code?: string }).code }, 'idle postgres client error');
});

let closing = false;
async function shutdown(): Promise<void> {
  if (closing) return;
  closing = true;
  try {
    await app.close();
  } finally {
    await pool.end();
  }
}
for (const signal of ['SIGTERM', 'SIGINT'] as const) {
  process.on(signal, () => {
    shutdown().then(
      () => process.exit(0),
      () => process.exit(1),
    );
  });
}

await getDummyHash();
await app.listen({ port: config.port, host: '0.0.0.0' });
