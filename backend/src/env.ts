import fs from 'node:fs';
import path from 'node:path';

export const DEFAULT_ENV_PATH = path.resolve(import.meta.dirname, '..', '.env');

/**
 * Loads a local .env file into process.env when present without overriding
 * variables already provided by the host environment (e.g. CI or Docker).
 */
export function loadLocalEnv(envPath: string = DEFAULT_ENV_PATH): boolean {
  if (!fs.existsSync(envPath)) {
    return false;
  }
  process.loadEnvFile(envPath);
  return true;
}
