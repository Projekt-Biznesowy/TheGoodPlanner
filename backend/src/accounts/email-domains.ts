export type BaseRole = 'student' | 'lecturer';

const DOMAIN_ROLES: ReadonlyMap<string, BaseRole> = new Map([
  ['student.pk.edu.pl', 'student'],
  ['pk.edu.pl', 'lecturer'],
]);

const LOCAL_PART = /^[a-z0-9._%+-]{1,64}$/;

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function roleForEmail(email: string): BaseRole | null {
  const parts = normalizeEmail(email).split('@');
  if (parts.length !== 2 || !LOCAL_PART.test(parts[0]!)) return null;
  return DOMAIN_ROLES.get(parts[1]!) ?? null;
}
