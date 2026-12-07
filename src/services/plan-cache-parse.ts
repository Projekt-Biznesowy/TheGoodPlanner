import { personalizationKey } from '@/data/plan-personalization';
import type {
  ChangeScope,
  ClassType,
  CohortInfo,
  DeliveryMode,
  GroupChoiceCodes,
  LecturerPlanResponse,
  MyPlanPersonalization,
  MyPlanResponse,
  OccurrenceStatus,
  PlanChangeKind,
  PlanOccurrence,
  PlanOccurrenceChangeNotice,
  Recurrence,
  SemesterCalendar,
  SemesterDayOff,
  StudyDegree,
  StudyMode,
} from '@/services/plan-types';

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
const CLASS_TYPES: ReadonlySet<ClassType> = new Set([
  'LECTURE',
  'EXERCISE',
  'LAB',
  'PROJECT',
  'SEMINAR',
  'LANGUAGE',
  'PE',
  'LECTURE_LAB',
  'LECTURE_EXERCISE',
]);
const DELIVERY_MODES: ReadonlySet<DeliveryMode> = new Set(['IN_PERSON', 'ONLINE']);
const RECURRENCES: ReadonlySet<Recurrence> = new Set(['WEEKLY', 'WEEK_A', 'WEEK_B', 'SELECTED_DATES']);
const OCCURRENCE_STATUSES: ReadonlySet<OccurrenceStatus> = new Set(['SCHEDULED', 'CHANGED', 'CANCELLED']);
const CHANGE_KINDS: ReadonlySet<PlanChangeKind> = new Set([
  'CANCELLATION',
  'ROOM_CHANGE',
  'TIME_CHANGE',
  'EXTRA_CLASS',
]);
const CHANGE_SCOPES: ReadonlySet<ChangeScope> = new Set(['OCCURRENCE', 'SERIES']);
const STUDY_DEGREES: ReadonlySet<StudyDegree> = new Set(['FIRST', 'SECOND']);
const STUDY_MODES: ReadonlySet<StudyMode> = new Set(['FULL_TIME', 'PART_TIME']);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isNullableString(value: unknown): value is string | null {
  return value === null || typeof value === 'string';
}

function isNonNegativeInt(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0;
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string');
}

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

function parseChangeNotice(raw: unknown): PlanOccurrenceChangeNotice | null | undefined {
  if (raw === null) {
    return null;
  }
  if (!isRecord(raw)) {
    return undefined;
  }
  if (
    typeof raw.id !== 'string' ||
    typeof raw.kind !== 'string' ||
    !CHANGE_KINDS.has(raw.kind as PlanChangeKind) ||
    typeof raw.scope !== 'string' ||
    !CHANGE_SCOPES.has(raw.scope as ChangeScope) ||
    !isNullableString(raw.comment)
  ) {
    return undefined;
  }
  return {
    id: raw.id,
    kind: raw.kind as PlanChangeKind,
    scope: raw.scope as ChangeScope,
    comment: raw.comment,
  };
}

function parseOccurrence(raw: unknown): PlanOccurrence | null {
  if (!isRecord(raw)) {
    return null;
  }
  const {
    id,
    seriesId,
    date,
    weekday,
    startTime,
    endTime,
    kind,
    subjectName,
    subjectCode,
    roomCode,
    lecturerName,
    deliveryMode,
    recurrence,
    status,
    teamsLink,
    groupLabel,
    changeNotice,
  } = raw;

  if (
    typeof id !== 'string' ||
    typeof seriesId !== 'string' ||
    typeof date !== 'string' ||
    typeof weekday !== 'number' ||
    !Number.isInteger(weekday) ||
    weekday < 1 ||
    weekday > 7 ||
    typeof startTime !== 'string' ||
    typeof endTime !== 'string' ||
    typeof kind !== 'string' ||
    !CLASS_TYPES.has(kind as ClassType) ||
    typeof subjectName !== 'string' ||
    typeof subjectCode !== 'string' ||
    typeof roomCode !== 'string' ||
    typeof lecturerName !== 'string' ||
    typeof deliveryMode !== 'string' ||
    !DELIVERY_MODES.has(deliveryMode as DeliveryMode) ||
    typeof recurrence !== 'string' ||
    !RECURRENCES.has(recurrence as Recurrence) ||
    typeof status !== 'string' ||
    !OCCURRENCE_STATUSES.has(status as OccurrenceStatus) ||
    !isNullableString(teamsLink) ||
    typeof groupLabel !== 'string'
  ) {
    return null;
  }

  const parsedNotice = parseChangeNotice(changeNotice);
  if (parsedNotice === undefined) {
    return null;
  }

  return {
    id,
    seriesId,
    date,
    weekday,
    startTime,
    endTime,
    kind: kind as ClassType,
    subjectName,
    subjectCode,
    roomCode,
    lecturerName,
    deliveryMode: deliveryMode as DeliveryMode,
    recurrence: recurrence as Recurrence,
    status: status as OccurrenceStatus,
    teamsLink,
    groupLabel,
    changeNotice: parsedNotice,
  };
}

function parseOccurrences(raw: unknown): PlanOccurrence[] | null {
  if (!Array.isArray(raw)) {
    return null;
  }
  const occurrences: PlanOccurrence[] = [];
  for (const entry of raw) {
    const parsed = parseOccurrence(entry);
    if (!parsed) {
      return null;
    }
    occurrences.push(parsed);
  }
  return occurrences;
}

function parseCohort(raw: unknown): CohortInfo | null {
  if (!isRecord(raw)) {
    return null;
  }
  const { id, facultyCode, fieldName, degree, studyMode, academicYear, semester, specialization } = raw;
  if (
    typeof id !== 'string' ||
    typeof facultyCode !== 'string' ||
    typeof fieldName !== 'string' ||
    typeof degree !== 'string' ||
    !STUDY_DEGREES.has(degree as StudyDegree) ||
    typeof studyMode !== 'string' ||
    !STUDY_MODES.has(studyMode as StudyMode) ||
    typeof academicYear !== 'string' ||
    typeof semester !== 'number' ||
    !Number.isFinite(semester) ||
    !isNullableString(specialization)
  ) {
    return null;
  }
  return {
    id,
    facultyCode,
    fieldName,
    degree: degree as StudyDegree,
    studyMode: studyMode as StudyMode,
    academicYear,
    semester,
    specialization,
  };
}

function parseGroups(raw: unknown): GroupChoiceCodes | null {
  if (!isRecord(raw)) {
    return null;
  }
  const { deanGroup, labGroup, exerciseGroup, languageGroup } = raw;
  if (
    typeof deanGroup !== 'string' ||
    !isNullableString(labGroup) ||
    !isNullableString(exerciseGroup) ||
    !isNullableString(languageGroup)
  ) {
    return null;
  }
  return { deanGroup, labGroup, exerciseGroup, languageGroup };
}

function parseSemester(raw: unknown): SemesterCalendar | null {
  if (!isRecord(raw)) {
    return null;
  }
  const { startDate, endDate, weekAStart, daysOff } = raw;
  if (
    typeof startDate !== 'string' ||
    typeof endDate !== 'string' ||
    typeof weekAStart !== 'string' ||
    !Array.isArray(daysOff)
  ) {
    return null;
  }
  const parsedDaysOff: SemesterDayOff[] = [];
  for (const item of daysOff) {
    if (!isRecord(item) || typeof item.date !== 'string' || typeof item.label !== 'string') {
      return null;
    }
    parsedDaysOff.push({ date: item.date, label: item.label });
  }
  return { startDate, endDate, weekAStart, daysOff: parsedDaysOff };
}

function parseServerPersonalization(raw: unknown): MyPlanPersonalization | null {
  if (!isRecord(raw)) {
    return null;
  }
  if (!isStringArray(raw.addedSeriesIds) || !isStringArray(raw.hiddenSeriesIds)) {
    return null;
  }
  return {
    addedSeriesIds: [...raw.addedSeriesIds],
    hiddenSeriesIds: [...raw.hiddenSeriesIds],
  };
}

function parseMyPlanResponse(raw: unknown): MyPlanResponse | null {
  if (!isRecord(raw)) {
    return null;
  }
  if (!isNonNegativeInt(raw.planVersion) || typeof raw.planHash !== 'string' || !isNonEmptyString(raw.savedAt)) {
    return null;
  }
  const cohort = parseCohort(raw.cohort);
  const groups = parseGroups(raw.groups);
  const semester = parseSemester(raw.semester);
  const occurrences = parseOccurrences(raw.occurrences);
  const personalization = parseServerPersonalization(raw.personalization);
  if (!cohort || !groups || !semester || !occurrences || !personalization) {
    return null;
  }
  return {
    planVersion: raw.planVersion,
    planHash: raw.planHash,
    savedAt: raw.savedAt,
    cohort,
    groups,
    semester,
    occurrences,
    personalization,
  };
}

function parseLecturerPlanResponse(raw: unknown): LecturerPlanResponse | null {
  if (!isRecord(raw)) {
    return null;
  }
  if (
    typeof raw.lecturerId !== 'string' ||
    typeof raw.displayName !== 'string' ||
    !isNonNegativeInt(raw.planVersion) ||
    typeof raw.planHash !== 'string' ||
    !isNonEmptyString(raw.updatedAt)
  ) {
    return null;
  }
  const occurrences = parseOccurrences(raw.occurrences);
  if (!occurrences) {
    return null;
  }
  return {
    lecturerId: raw.lecturerId,
    displayName: raw.displayName,
    planVersion: raw.planVersion,
    planHash: raw.planHash,
    updatedAt: raw.updatedAt,
    occurrences,
  };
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
