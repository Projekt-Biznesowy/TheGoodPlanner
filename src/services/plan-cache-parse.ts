import { personalizationKey } from '@/data/plan-personalization';
import {
  isNonEmptyString,
  isNonNegativeInt,
  isRecord,
  parseLecturerPlanResponse,
  parseMyPlanResponse,
} from '@/services/plan-parse';
import type { LecturerPlanResponse, MyPlanResponse } from '@/services/plan-types';

/**
 * Pure parser, serializer, and key helpers for the versioned offline device plan cache (SCRUM-87.2).
 * Separate from `SCRUM-39`'s `src/services/plan-storage.ts` (admin XLSX import).
 */

export const PLAN_CACHE_SCHEMA_VERSION = 1 as const;
export const PLAN_CACHE_DIR_NAME = 'plan-cache';
export const PLAN_CACHE_STORAGE_PREFIX = 'thegoodplanner.plan-cache.v1';

export type PlanCacheRole = 'student' | 'starosta' | 'lecturer';

export interface PlanCacheUser {
  id: string;
  email: string;
}

export type PlanCacheUserOrKey = PlanCacheUser | string;

export interface CachedStudentPlanEnvelope {
  schemaVersion: typeof PLAN_CACHE_SCHEMA_VERSION;
  userKey: string;
  role: 'student' | 'starosta';
  planVersion: number;
  planHash: string;
  savedAt: string;
  lastSyncedAt: string;
  plan: MyPlanResponse;
}

export interface CachedLecturerPlanEnvelope {
  schemaVersion: typeof PLAN_CACHE_SCHEMA_VERSION;
  userKey: string;
  role: 'lecturer';
  planVersion: number;
  planHash: string;
  savedAt: string;
  lastSyncedAt: string;
  plan: LecturerPlanResponse;
}

export type CachedPlanEnvelope = CachedStudentPlanEnvelope | CachedLecturerPlanEnvelope;

export type SaveCachedPlanInput =
  | (Omit<CachedStudentPlanEnvelope, 'schemaVersion'> & { schemaVersion?: typeof PLAN_CACHE_SCHEMA_VERSION })
  | (Omit<CachedLecturerPlanEnvelope, 'schemaVersion'> & { schemaVersion?: typeof PLAN_CACHE_SCHEMA_VERSION });

const STUDENT_ROLES: ReadonlySet<string> = new Set(['student', 'starosta']);

function fnv1aHash32(input: string, seed: number): number {
  let hash = seed >>> 0;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/** Resolves `personalizationKey(user)` or validates a non-empty user key string. */
export function resolvePlanCacheUserKey(userOrKey: PlanCacheUserOrKey): string | null {
  if (typeof userOrKey === 'string') {
    return userOrKey.trim().length > 0 ? userOrKey : null;
  }
  if (!isRecord(userOrKey) || typeof userOrKey.id !== 'string' || typeof userOrKey.email !== 'string') {
    return null;
  }
  const key = personalizationKey(userOrKey);
  return key.length > 1 ? key : null;
}

/** Builds a filesystem-safe, collision-resistant filename for one user's offline plan cache. */
export function planCacheFileName(userKey: string): string {
  const slug = userKey
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 32);
  const h1 = fnv1aHash32(userKey, 0x811c9dc5).toString(16).padStart(8, '0');
  const h2 = fnv1aHash32(`${userKey.length}:${userKey}`, 0x9e3779b9).toString(16).padStart(8, '0');
  return slug ? `plan-${slug}-${h1}${h2}.json` : `plan-${h1}${h2}.json`;
}

/** Builds the `localStorage` key for one user's offline plan cache on web. */
export function planCacheWebKey(userKey: string): string {
  return `${PLAN_CACHE_STORAGE_PREFIX}:${encodeURIComponent(userKey)}`;
}

function validateEnvelope(raw: unknown, expectedUserKey?: string): CachedPlanEnvelope | null {
  if (!isRecord(raw)) {
    return null;
  }
  if (raw.schemaVersion !== PLAN_CACHE_SCHEMA_VERSION) {
    return null;
  }
  if (!isNonEmptyString(raw.userKey)) {
    return null;
  }
  if (expectedUserKey !== undefined && raw.userKey !== expectedUserKey) {
    return null;
  }
  if (!isNonNegativeInt(raw.planVersion) || typeof raw.planHash !== 'string') {
    return null;
  }
  if (!isNonEmptyString(raw.savedAt) || !isNonEmptyString(raw.lastSyncedAt)) {
    return null;
  }

  if (typeof raw.role === 'string' && STUDENT_ROLES.has(raw.role)) {
    const plan = parseMyPlanResponse(raw.plan);
    if (!plan) {
      return null;
    }
    return {
      schemaVersion: PLAN_CACHE_SCHEMA_VERSION,
      userKey: raw.userKey,
      role: raw.role as 'student' | 'starosta',
      planVersion: raw.planVersion,
      planHash: raw.planHash,
      savedAt: raw.savedAt,
      lastSyncedAt: raw.lastSyncedAt,
      plan,
    };
  }

  if (raw.role === 'lecturer') {
    const plan = parseLecturerPlanResponse(raw.plan);
    if (!plan) {
      return null;
    }
    return {
      schemaVersion: PLAN_CACHE_SCHEMA_VERSION,
      userKey: raw.userKey,
      role: 'lecturer',
      planVersion: raw.planVersion,
      planHash: raw.planHash,
      savedAt: raw.savedAt,
      lastSyncedAt: raw.lastSyncedAt,
      plan,
    };
  }

  return null;
}

/** Serializes a validated v1 plan cache envelope; returns null if the envelope is invalid. */
export function serializeCachedPlan(input: SaveCachedPlanInput): string | null {
  const candidate = {
    ...input,
    schemaVersion: input.schemaVersion ?? PLAN_CACHE_SCHEMA_VERSION,
  };
  const validated = validateEnvelope(candidate);
  if (!validated) {
    return null;
  }
  return JSON.stringify(validated);
}

/**
 * Parses and validates a stored plan cache JSON payload against `PLAN_CACHE_SCHEMA_VERSION = 1`.
 * Returns `null` when missing, malformed, from another schema version, or belonging to another user.
 */
export function parseCachedPlan(raw: string | null | undefined, expectedUserKey?: string): CachedPlanEnvelope | null {
  if (!raw || raw.trim().length === 0) {
    return null;
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  return validateEnvelope(parsed, expectedUserKey);
}
