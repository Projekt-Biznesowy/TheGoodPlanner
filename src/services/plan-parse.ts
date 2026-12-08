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
  PlanVersionResponse,
  Recurrence,
  SemesterCalendar,
  SemesterDayOff,
  StudyDegree,
  StudyMode,
} from '@/services/plan-types';

/**
 * Shared runtime validators for OpenAPI plan payloads (`contract/openapi.yaml`).
 * Used by both `plan-http.ts` and `plan-cache-parse.ts` so HTTP and cache rules never drift.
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

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

export function isNullableString(value: unknown): value is string | null {
  return value === null || typeof value === 'string';
}

export function isNonNegativeInt(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0;
}

export function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string');
}

export function parseChangeNotice(raw: unknown): PlanOccurrenceChangeNotice | null | undefined {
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

export function parseOccurrence(raw: unknown): PlanOccurrence | null {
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

export function parseOccurrences(raw: unknown): PlanOccurrence[] | null {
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

export function parseCohort(raw: unknown): CohortInfo | null {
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

export function parseGroups(raw: unknown): GroupChoiceCodes | null {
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

export function parseSemester(raw: unknown): SemesterCalendar | null {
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

export function parsePersonalization(raw: unknown): MyPlanPersonalization | null {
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

export function parsePlanVersionResponse(raw: unknown): PlanVersionResponse | null {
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

export function parseMyPlanResponse(raw: unknown): MyPlanResponse | null {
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

export function parseLecturerPlanResponse(raw: unknown): LecturerPlanResponse | null {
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
