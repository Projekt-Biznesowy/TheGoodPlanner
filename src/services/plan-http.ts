import { createHttpClient, type HttpClient, type HttpFailure, type HttpResult } from '@/services/http-client';
import type {
  ChangeScope,
  ClassType,
  CohortInfo,
  DeliveryMode,
  GetLecturerPlanOptions,
  GetLecturerPlanResult,
  GetMyPlanOptions,
  GetMyPlanResult,
  GroupChoiceCodes,
  LecturerPlanResponse,
  MyPlanPersonalization,
  MyPlanResponse,
  OccurrenceStatus,
  PlanChangeKind,
  PlanError,
  PlanOccurrence,
  PlanOccurrenceChangeNotice,
  PlanService,
  PlanVersionOptions,
  PlanVersionResponse,
  PlanVersionResult,
  Recurrence,
  SemesterCalendar,
  SemesterDayOff,
  StudyDegree,
  StudyMode,
} from '@/services/plan-types';

/**
 * HTTP implementation of `PlanService` (`SCRUM-83`, `SCRUM-87.3`) backed by the shared `HttpClient`.
 * Never calls `fetch` directly; maps HTTP status codes and payloads to typed `PlanResult` values.
 */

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

function parseChangeNotice(raw: unknown): PlanOccurrenceChangeNotice | null | undefined {
  if (raw === null) {
    return null;
  }
  if (!isRecord(raw)) {
    return undefined;
  }
  if (
    !isNonEmptyString(raw.id) ||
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
    !isNonEmptyString(id) ||
    !isNonEmptyString(seriesId) ||
    !isNonEmptyString(date) ||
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
  for (const item of raw) {
    const parsed = parseOccurrence(item);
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
    !isNonEmptyString(id) ||
    typeof facultyCode !== 'string' ||
    typeof fieldName !== 'string' ||
    typeof degree !== 'string' ||
    !STUDY_DEGREES.has(degree as StudyDegree) ||
    typeof studyMode !== 'string' ||
    !STUDY_MODES.has(studyMode as StudyMode) ||
    typeof academicYear !== 'string' ||
    typeof semester !== 'number' ||
    !Number.isInteger(semester) ||
    semester < 1 ||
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
    !isNonEmptyString(startDate) ||
    !isNonEmptyString(endDate) ||
    !isNonEmptyString(weekAStart) ||
    !Array.isArray(daysOff)
  ) {
    return null;
  }
  const parsedDaysOff: SemesterDayOff[] = [];
  for (const item of daysOff) {
    if (!isRecord(item) || !isNonEmptyString(item.date) || typeof item.label !== 'string') {
      return null;
    }
    parsedDaysOff.push({ date: item.date, label: item.label });
  }
  return { startDate, endDate, weekAStart, daysOff: parsedDaysOff };
}

function parsePersonalization(raw: unknown): MyPlanPersonalization | null {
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

function parsePlanVersionResponse(raw: unknown): PlanVersionResponse | null {
  if (!isRecord(raw)) {
    return null;
  }
  if (
    !isNonEmptyString(raw.cohortId) ||
    !isNonNegativeInt(raw.planVersion) ||
    typeof raw.planHash !== 'string' ||
    !isNonEmptyString(raw.updatedAt)
  ) {
    return null;
  }
  return {
    cohortId: raw.cohortId,
    planVersion: raw.planVersion,
    planHash: raw.planHash,
    updatedAt: raw.updatedAt,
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
  const personalization = parsePersonalization(raw.personalization);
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
    !isNonEmptyString(raw.lecturerId) ||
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

function buildPlanPath(basePath: string, weekStart: string | undefined): string {
  const trimmed = weekStart?.trim();
  if (!trimmed) {
    return basePath;
  }
  return `${basePath}?weekStart=${encodeURIComponent(trimmed)}`;
}

function mapPlanFailure(failure: HttpFailure): PlanError {
  if (failure.kind === 'network-error' || failure.kind === 'timeout') {
    return 'network-error';
  }
  if (failure.kind === 'invalid-response') {
    return 'server-error';
  }
  if (failure.kind === 'server-error') {
    return failure.status === 503 || failure.error === 'unavailable' ? 'unavailable' : 'server-error';
  }
  if (failure.status === 401 || failure.error === 'unauthorized') {
    return 'unauthorized';
  }
  if (failure.status === 403 || failure.error === 'forbidden') {
    return 'forbidden';
  }
  switch (failure.error) {
    case 'groups-not-chosen':
    case 'lecturer-not-linked':
    case 'invalid-input':
    case 'unavailable':
      return failure.error;
    default:
      return 'server-error';
  }
}

async function safeRequest<T>(run: () => Promise<HttpResult<T>>): Promise<HttpResult<T>> {
  try {
    return await run();
  } catch {
    return { ok: false, kind: 'network-error', message: 'Unexpected client failure' };
  }
}

/**
 * Creates an HTTP-backed `PlanService` using the shared `HttpClient`.
 */
export function createPlanHttp(client: HttpClient = createHttpClient()): PlanService {
  return {
    async getPlanVersion(token: string, options?: PlanVersionOptions): Promise<PlanVersionResult> {
      if (!token.trim()) {
        return { ok: false, error: 'unauthorized' };
      }
      const result = await safeRequest(() =>
        client.get('/plans/version', {
          token,
          signal: options?.signal,
        }),
      );
      if (!result.ok) {
        return { ok: false, error: mapPlanFailure(result) };
      }
      if (result.status !== 200) {
        return { ok: false, error: 'server-error' };
      }
      const data = parsePlanVersionResponse(result.data);
      if (!data) {
        return { ok: false, error: 'server-error' };
      }
      return {
        ok: true,
        data,
        planVersion: result.planVersion ?? data.planVersion,
        planHash: result.planHash ?? data.planHash,
      };
    },

    async getMyPlan(token: string, options?: GetMyPlanOptions): Promise<GetMyPlanResult> {
      if (!token.trim()) {
        return { ok: false, error: 'unauthorized' };
      }
      const ifNoneMatch = options?.ifNoneMatch?.trim();
      const headers = ifNoneMatch ? { 'If-None-Match': ifNoneMatch } : undefined;
      const result = await safeRequest(() =>
        client.get(buildPlanPath('/plans/my', options?.weekStart), {
          token,
          headers,
          signal: options?.signal,
        }),
      );
      if (!result.ok) {
        return { ok: false, error: mapPlanFailure(result) };
      }
      if (result.status === 304) {
        return {
          ok: true,
          status: 'not-modified',
          ...(result.etag ? { etag: result.etag } : {}),
          ...(result.planVersion !== undefined ? { planVersion: result.planVersion } : {}),
          ...(result.planHash ? { planHash: result.planHash } : {}),
        };
      }
      if (result.status !== 200) {
        return { ok: false, error: 'server-error' };
      }
      const data = parseMyPlanResponse(result.data);
      if (!data) {
        return { ok: false, error: 'server-error' };
      }
      return {
        ok: true,
        status: 'ok',
        data,
        ...(result.etag ? { etag: result.etag } : {}),
        planVersion: result.planVersion ?? data.planVersion,
        planHash: result.planHash ?? data.planHash,
      };
    },

    async getLecturerPlan(token: string, options?: GetLecturerPlanOptions): Promise<GetLecturerPlanResult> {
      if (!token.trim()) {
        return { ok: false, error: 'unauthorized' };
      }
      const result = await safeRequest(() =>
        client.get(buildPlanPath('/plans/lecturer', options?.weekStart), {
          token,
          signal: options?.signal,
        }),
      );
      if (!result.ok) {
        return { ok: false, error: mapPlanFailure(result) };
      }
      if (result.status !== 200) {
        return { ok: false, error: 'server-error' };
      }
      const data = parseLecturerPlanResponse(result.data);
      if (!data) {
        return { ok: false, error: 'server-error' };
      }
      return {
        ok: true,
        data,
        planVersion: result.planVersion ?? data.planVersion,
        planHash: result.planHash ?? data.planHash,
      };
    },
  };
}

export const planService: PlanService = createPlanHttp();
