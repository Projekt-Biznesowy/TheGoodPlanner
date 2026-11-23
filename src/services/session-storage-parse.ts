import type { AuthSession, AuthUser, UserRole } from '@/services/auth-types';

export const SESSION_STORAGE_KEY = 'thegoodplanner.session.v1';

const VALID_ROLES: ReadonlySet<UserRole> = new Set(['student', 'starosta', 'lecturer', 'admin']);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function parseGroups(raw: unknown): AuthUser['groups'] | undefined {
  if (raw === null) {
    return null;
  }
  if (!isRecord(raw)) {
    return undefined;
  }
  const { field, deanGroup, lab, exercise } = raw;
  if (typeof field !== 'string' || typeof deanGroup !== 'string' || typeof lab !== 'string' || typeof exercise !== 'string') {
    return undefined;
  }
  return { field, deanGroup, lab, exercise };
}

function parseUser(raw: unknown): AuthUser | null {
  if (!isRecord(raw)) {
    return null;
  }
  const { id, role, name, email, field, groups } = raw;
  if (typeof id !== 'string' || typeof name !== 'string' || typeof email !== 'string') {
    return null;
  }
  if (typeof role !== 'string' || !VALID_ROLES.has(role as UserRole)) {
    return null;
  }
  if (field !== null && typeof field !== 'string') {
    return null;
  }
  const parsedGroups = parseGroups(groups);
  if (parsedGroups === undefined) {
    return null;
  }
  return {
    id,
    role: role as UserRole,
    name,
    email,
    field,
    groups: parsedGroups,
  };
}

/** Serializes an auth session to JSON for device storage. */
export function serializeSession(session: AuthSession): string {
  return JSON.stringify(session);
}

/** Parses and validates a stored auth session; returns null if missing or malformed. */
export function parseSession(raw: string | null): AuthSession | null {
  if (!raw) {
    return null;
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isRecord(parsed) || typeof parsed.token !== 'string' || parsed.token.length === 0) {
    return null;
  }
  const user = parseUser(parsed.user);
  if (!user) {
    return null;
  }
  return { token: parsed.token, user };
}
