import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';

export const CODE_LENGTH = 6;
export const CODE_TTL_MS = 15 * 60_000;
export const CODE_MAX_ATTEMPTS = 5;

export type CodePurpose = 'email_verify' | 'password_reset';

export interface CodeRow {
  userId: string;
  purpose: CodePurpose;
  codeHash: Buffer;
  attempts: number;
  maxAttempts: number;
  expiresAt: Date;
  usedAt: Date | null;
}

export type CodeCheckResult = 'ok' | 'invalid-code' | 'code-expired' | 'code-blocked';

const CODE_PATTERN = /^\d{6}$/;

export function generateCode(): string {
  return randomInt(0, 10 ** CODE_LENGTH).toString().padStart(CODE_LENGTH, '0');
}

export function hashCode(code: string, purpose: CodePurpose, userId: string, key: Buffer): Buffer {
  return createHmac('sha256', key).update(`${purpose}\n${userId}\n${code}`).digest();
}

export function checkCode(row: CodeRow, input: string, now: Date, key: Buffer): CodeCheckResult {
  if (row.usedAt !== null) return 'invalid-code';
  if (!(now.getTime() < row.expiresAt.getTime())) return 'code-expired';
  if (!(row.attempts < row.maxAttempts)) return 'code-blocked';
  if (!CODE_PATTERN.test(input)) return 'invalid-code';
  const candidate = hashCode(input, row.purpose, row.userId, key);
  if (candidate.length !== row.codeHash.length) return 'invalid-code';
  return timingSafeEqual(candidate, row.codeHash) ? 'ok' : 'invalid-code';
}
