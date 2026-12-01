export type BaseRole = 'student' | 'lecturer';

export interface ParsedEmail {
  email: string;
  localPart: string;
  domain: string;
}

const MAX_EMAIL_LENGTH = 254;
const LOCAL_PART = /^[a-z0-9._%+-]{1,64}$/;
const DOMAIN_PART =
  /^(?=.{1,253}$)[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/;

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function parseEmail(email: string): ParsedEmail | null {
  const normalized = normalizeEmail(email);
  if (normalized.length === 0 || normalized.length > MAX_EMAIL_LENGTH) return null;
  const parts = normalized.split('@');
  if (parts.length !== 2) return null;
  const [localPart, domain] = parts;
  if (!localPart || !domain) return null;
  if (!LOCAL_PART.test(localPart) || !DOMAIN_PART.test(domain)) return null;
  return { email: normalized, localPart, domain };
}
