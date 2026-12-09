import { createAccountsRepo } from './accounts/accounts-repo.ts';
import { createVerificationRepo } from './accounts/verification-repo.ts';
import { getDummyHash } from './accounts/password.ts';
import { createRoleAssignmentsRepo } from './accounts/role-assignments-repo.ts';
import { buildApp } from './app.ts';
import {
  loadCodeHmacKey,
  loadConfig,
  loadMailConfig,
  loadPdfReaderConfig,
  pdfReaderStartupWarning,
} from './config.ts';
import { createPool } from './db.ts';
import { loadLocalEnv } from './env.ts';
import { createGroupsRepo } from './groups/groups-repo.ts';
import { createPlanImportRepo } from './imports/import-repo.ts';
import { createPlansRepo } from './plans/plan-repo.ts';
import { createSmtpMailer } from './mail/smtp-mailer.ts';
import { createPgSessionStore } from './session/pg-session-store.ts';

loadLocalEnv();

let config: ReturnType<typeof loadConfig>;
let codeHmacKey: Buffer;
let mailer: ReturnType<typeof createSmtpMailer>;
let pdfReader: ReturnType<typeof loadPdfReaderConfig>;
try {
  config = loadConfig();
  codeHmacKey = loadCodeHmacKey();
  pdfReader = loadPdfReaderConfig();
  const mailConfig = loadMailConfig();
  mailer = createSmtpMailer({ url: mailConfig.smtpUrl, from: mailConfig.from, requireTls: mailConfig.requireTls });
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`Invalid configuration: ${message}`);
  process.exit(1);
}

const pool = createPool(config.databaseUrl);
const app = buildApp({
  db: pool,
  sessionStore: createPgSessionStore(pool),
  accounts: createAccountsRepo(pool),
  roleAssignments: createRoleAssignmentsRepo(pool),
  planImports: createPlanImportRepo(pool),
  pdfReader,

  groups: createGroupsRepo(pool),

  plans: createPlansRepo(pool),

  mailer,
  verification: createVerificationRepo(pool, { key: codeHmacKey }),
  corsOrigins: config.corsOrigins,
  logger: true,
});

const pdfReaderWarning = pdfReaderStartupWarning(pdfReader);
if (pdfReaderWarning) app.log.warn(pdfReaderWarning);

if (config.corsOrigins.length > 0) {
  app.log.info({ corsOrigins: config.corsOrigins }, 'CORS allowed origins');
} else {
  app.log.warn('CORS_ORIGINS is empty: web clients are blocked');
}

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

try {
  await getDummyHash();
  await app.listen({ port: config.port, host: '0.0.0.0' });
} catch (error) {
  app.log.error({ err: error }, 'failed to start server');
  await pool.end();
  process.exit(1);
}
