import type { AuthSession, AuthUser, UserRole } from '@/services/auth-types';

export const SESSION_STORAGE_KEY = 'thegoodplanner.session.v1';

const VALID_ROLES: ReadonlySet<UserRole> = new Set(['student', 'starosta', 'lecturer', 'admin']);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

const PLAN_KINDS: ReadonlySet<string> = new Set(['dean', 'lab', 'exercise', 'language']);

type ParsedPlan = NonNullable<NonNullable<AuthUser['groups']>['plan']>;

/** Plan groups of a stored choice; null when they are malformed. */
function parsePlan(raw: unknown): ParsedPlan | null {
  if (!isRecord(raw) || typeof raw.cohortId !== 'string' || !Array.isArray(raw.groups)) {
    return null;
  }
  const groups: ParsedPlan['groups'] = [];
  for (const item of raw.groups) {
    if (
      !isRecord(item) ||
      typeof item.code !== 'string' ||
      typeof item.label !== 'string' ||
      typeof item.kind !== 'string' ||
      !PLAN_KINDS.has(item.kind)
    ) {
      return null;
    }
    groups.push({ code: item.code, kind: item.kind as ParsedPlan['groups'][number]['kind'], label: item.label });
  }
  return { cohortId: raw.cohortId, groups };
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
  if (raw.plan === undefined) {
    return { field, deanGroup, lab, exercise };
  }
  const plan = parsePlan(raw.plan);
  return plan ? { field, deanGroup, lab, exercise, plan } : undefined;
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
