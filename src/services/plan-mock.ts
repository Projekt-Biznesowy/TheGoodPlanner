import { INITIAL_CHOICE } from '@/data/groups';
import { LECTURER_CLASSES } from '@/data/mock-lecturer';
import {
  type ChangeKind,
  type ClassKind,
  type ClassRecurrence,
  SCHEDULE_DAYS,
  type ScheduleClassItem,
  type ScheduleDay,
} from '@/data/mock-schedule';
import { type SemesterCalendar as UiSemesterCalendar, WINTER_SEMESTER_2026 } from '@/data/mock-semester';
import { addDays, currentWeekMonday, localIsoDate, meetsOn, semesterMondays, weekdayIndex } from '@/data/semester';
import type {
  ClassType,
  CohortInfo,
  GetLecturerPlanOptions,
  GetLecturerPlanResult,
  GetMyPlanOptions,
  GetMyPlanResult,
  GroupChoiceCodes,
  LecturerPlanResponse,
  MyPlanResponse,
  PlanChangeKind,
  PlanOccurrence,
  PlanOccurrenceChangeNotice,
  PlanService,
  PlanVersionOptions,
  PlanVersionResult,
  Recurrence,
  SemesterCalendar as ApiSemesterCalendar,
  SemesterDayOff,
} from '@/services/plan-types';
import { sampleChangesForToken, studentDaysForToken, studentProfileForToken } from '@/services/student-plan-mock';

/**
 * Contract-compliant mock implementation of `PlanService` (`SCRUM-83`, `SCRUM-87.3`)
 * built on existing demo schedule/semester data and ready to accept `MOCK_PLAN_CLASSES` templates.
 */

export type PlanMockScenario = 'ready' | 'loading' | 'first-offline' | 'error';

const SCENARIOS: readonly PlanMockScenario[] = ['ready', 'loading', 'first-offline', 'error'];

export const DEFAULT_MOCK_COHORT: CohortInfo = {
  id: '11111111-1111-4111-8111-111111111101',
  facultyCode: 'WIiM',
  fieldName: 'Informatyka',
  degree: 'FIRST',
  studyMode: 'FULL_TIME',
  academicYear: '2026/2027',
  semester: 3,
  specialization: null,
};

export const DEFAULT_MOCK_GROUPS: GroupChoiceCodes = {
  deanGroup: INITIAL_CHOICE.deanGroup,
  labGroup: INITIAL_CHOICE.lab,
  exerciseGroup: INITIAL_CHOICE.exercise,
  languageGroup: null,
};

const UI_KIND_TO_API: Record<ClassKind, ClassType> = {
  lecture: 'LECTURE',
  exercise: 'EXERCISE',
  lab: 'LAB',
  project: 'PROJECT',
  language: 'LANGUAGE',
};

const UI_CHANGE_TO_API: Record<ChangeKind, PlanChangeKind> = {
  room: 'ROOM_CHANGE',
  time: 'TIME_CHANGE',
  cancellation: 'CANCELLATION',
  extra: 'EXTRA_CLASS',
};

const UI_RECURRENCE_TO_API: Record<ClassRecurrence, Recurrence> = {
  weekly: 'WEEKLY',
  weekA: 'WEEK_A',
  weekB: 'WEEK_B',
};

const DEFAULT_LECTURER_ID = '55555555-5555-4555-8555-555555555501';
const DEFAULT_LECTURER_NAME = 'dr Anna Nowak';

export interface PlanMockOptions {
  scenario?: PlanMockScenario;
  delayMs?: number;
  now?: () => Date;
  planVersion?: number;
  cohort?: CohortInfo;
  groups?: GroupChoiceCodes;
  calendar?: UiSemesterCalendar;
  /** Base student week template (defaults to `SCHEDULE_DAYS`, ready for `studentPlanTemplate` output). */
  scheduleDays?: readonly ScheduleDay[];
  /** Optional dynamic student template resolver (e.g. per cohort/groups from `MOCK_PLAN_CLASSES`). */
  resolveStudentDays?: (token: string) => readonly ScheduleDay[] | null;
  /** Optional cohort and groups of the student behind the token (e.g. a plan-file account); else `cohort` / `groups`. */
  resolveStudentProfile?: (token: string) => { cohort: CohortInfo; groups: GroupChoiceCodes } | null;
  /** Optional last step on the student's occurrences before the plan hash (e.g. demo changes for plan-file accounts). */
  adjustStudentOccurrences?: (
    token: string,
    occurrences: PlanOccurrence[],
    today: string,
    calendar: UiSemesterCalendar,
  ) => PlanOccurrence[];
  lecturerId?: string;
  lecturerName?: string;
  lecturerDays?: readonly ScheduleDay[];
}

export function scenarioFromEnv(value: string | undefined = process.env.EXPO_PUBLIC_PLAN_SCENARIO): PlanMockScenario {
  return SCENARIOS.find((scenario) => scenario === value) ?? 'ready';
}

function fnv1aHash32(input: string, seed: number): number {
  let hash = seed >>> 0;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

function computePlanHash(payload: unknown): string {
  const serialized = JSON.stringify(payload);
  const h1 = fnv1aHash32(serialized, 0x811c9dc5).toString(16).padStart(8, '0');
  const h2 = fnv1aHash32(`${serialized.length}:${serialized}`, 0x9e3779b9).toString(16).padStart(8, '0');
  return `sha256:${h1}${h2}`;
}

function padTime(time: string): string {
  const trimmed = time.trim();
  const match = /^(\d{1,2}):(\d{2})$/.exec(trimmed);
  if (!match) {
    return trimmed;
  }
  return `${match[1].padStart(2, '0')}:${match[2]}`;
}

function extractRoomCode(item: ScheduleClassItem): string {
  const trimmed = item.room.trim();
  if (item.remote) {
    return trimmed || 'Zdalnie';
  }
  return trimmed.replace(/^s\.\s*/i, '');
}

function deriveSubjectCode(title: string): string {
  const words = title
    .trim()
    .split(/\s+/)
    .filter((word) => word.length >= 2);
  if (words.length === 0) {
    return 'ZAJ';
  }
  if (words.length === 1) {
    return words[0].slice(0, 3).toUpperCase();
  }
  return words
    .slice(0, 4)
    .map((word) => word[0].toUpperCase())
    .join('');
}

function toApiChangeNotice(item: ScheduleClassItem, occurrenceId: string): PlanOccurrenceChangeNotice | null {
  if (!item.changeKind && !item.changeNotice && !item.cancelled) {
    return null;
  }
  const kind: PlanChangeKind = item.cancelled
    ? 'CANCELLATION'
    : UI_CHANGE_TO_API[item.changeKind ?? 'room'];
  return {
    id: `notice-${occurrenceId}`,
    kind,
    scope: 'OCCURRENCE',
    comment: item.changeNotice?.trim() || null,
  };
}

function toApiSemester(calendar: UiSemesterCalendar): ApiSemesterCalendar {
  const daysOff: SemesterDayOff[] = [];
  for (const range of calendar.daysOff) {
    for (let date = range.from; date <= range.to; date = addDays(date, 1)) {
      daysOff.push({ date, label: range.label });
    }
  }
  return {
    startDate: calendar.start,
    endDate: calendar.end,
    weekAStart: calendar.weekAMonday,
    daysOff,
  };
}

function toPlanOccurrence(
  item: ScheduleClassItem,
  date: string,
  occurrenceId: string,
  defaultGroupLabel: string,
): PlanOccurrence {
  const changeNotice = toApiChangeNotice(item, occurrenceId);
  return {
    id: occurrenceId,
    seriesId: item.id,
    date,
    weekday: weekdayIndex(date) + 1,
    startTime: padTime(item.startTime),
    endTime: padTime(item.endTime),
    kind: UI_KIND_TO_API[item.kind],
    subjectName: item.title,
    subjectCode: deriveSubjectCode(item.title),
    roomCode: extractRoomCode(item),
    lecturerName: item.lecturer,
    deliveryMode: item.remote ? 'ONLINE' : 'IN_PERSON',
    recurrence: item.recurrence ? UI_RECURRENCE_TO_API[item.recurrence] : 'WEEKLY',
    status: item.cancelled ? 'CANCELLED' : changeNotice ? 'CHANGED' : 'SCHEDULED',
    teamsLink: item.teamsUrl?.trim() || null,
    groupLabel: item.groupLabel?.trim() || defaultGroupLabel,
    changeNotice,
  };
}

function defaultGroupLabelFor(item: ScheduleClassItem, groups: GroupChoiceCodes): string {
  if (item.groupLabel?.trim()) {
    return item.groupLabel.trim();
  }
  if (item.kind === 'lab' && groups.labGroup) {
    return `${groups.deanGroup} · ${groups.labGroup}`;
  }
  if (item.kind === 'exercise' && groups.exerciseGroup) {
    return `${groups.deanGroup} · ${groups.exerciseGroup}`;
  }
  return groups.deanGroup;
}

/**
 * Expands a Monday-to-Friday (or Mon-Sun) `ScheduleDay[]` template into OpenAPI `PlanOccurrence[]`
 * across either one requested `weekStart` or the whole semester calendar.
 */
export function buildMockOccurrencesFromSchedule(
  days: readonly ScheduleDay[],
  calendar: UiSemesterCalendar,
  options?: {
    weekStart?: string;
    liveMonday?: string;
    groups?: GroupChoiceCodes;
  },
): PlanOccurrence[] {
  const groups = options?.groups ?? DEFAULT_MOCK_GROUPS;
  const mondays = options?.weekStart ? [options.weekStart] : semesterMondays(calendar);
  const occurrences: PlanOccurrence[] = [];

  for (const monday of mondays) {
    const isLiveWeek = options?.liveMonday !== undefined && monday === options.liveMonday;
    days.forEach((day, fallbackIndex) => {
      const dayOffset = day.date ? weekdayIndex(day.date) : fallbackIndex;
      const date = addDays(monday, dayOffset);
      if (date < calendar.start || date > calendar.end) {
        return;
      }
      for (const item of day.classes) {
        if (!meetsOn(calendar, item, date)) {
          continue;
        }
        const occurrenceId = isLiveWeek ? item.id : `${date}:${item.id}`;
        occurrences.push(toPlanOccurrence(item, date, occurrenceId, defaultGroupLabelFor(item, groups)));
      }
    });
  }

  return occurrences;
}

function buildDefaultLecturerDays(lecturerName: string): ScheduleDay[] {
  const gl7Meta = LECTURER_CLASSES.find((entry) => entry.id === 'lect-gl7');
  return SCHEDULE_DAYS.map((day) => {
    const ownClasses = day.classes
      .filter((item) => item.lecturer === lecturerName)
      .map((item) => ({ ...item }));
    if (day.id === 'mon-9' && gl7Meta) {
      ownClasses.push({
        id: gl7Meta.id,
        startTime: '12:15',
        endTime: '13:45',
        kind: 'lab',
        title: 'Bazy danych',
        room: `s. ${gl7Meta.room}`,
        lecturer: lecturerName,
        groupLabel: gl7Meta.groupLabel,
      });
    }
    return {
      ...day,
      classes: ownClasses,
    };
  });
}

function normalizeEtagValue(value: string): string {
  return value
    .trim()
    .replace(/^W\//i, '')
    .replace(/^"+|"+$/g, '');
}

function matchesIfNoneMatch(ifNoneMatch: string | undefined, planHash: string, etag: string): boolean {
  const raw = ifNoneMatch?.trim();
  if (!raw) {
    return false;
  }
  if (raw === '*') {
    return true;
  }
  const normalizedHash = normalizeEtagValue(planHash);
  const normalizedEtag = normalizeEtagValue(etag);
  return raw
    .split(',')
    .map(normalizeEtagValue)
    .some((candidate) => candidate.length > 0 && (candidate === normalizedHash || candidate === normalizedEtag));
}

function waitWithSignal(delayMs: number, signal?: AbortSignal): Promise<'ok' | 'aborted'> {
  if (signal?.aborted) {
    return Promise.resolve('aborted');
  }
  if (delayMs <= 0) {
    return Promise.resolve('ok');
  }
  return new Promise((resolve) => {
    let settled = false;
    const onAbort = () => {
      if (settled) {
        return;
      }
      settled = true;
      clearTimeout(timer);
      resolve('aborted');
    };
    const timer = setTimeout(() => {
      if (settled) {
        return;
      }
      settled = true;
      signal?.removeEventListener('abort', onAbort);
      resolve('ok');
    }, delayMs);
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

function waitPendingWithSignal(signal?: AbortSignal): Promise<'aborted'> {
  if (signal?.aborted) {
    return Promise.resolve('aborted');
  }
  return new Promise((resolve) => {
    signal?.addEventListener('abort', () => resolve('aborted'), { once: true });
  });
}

/**
 * Creates a contract-compliant mock `PlanService` implementing `getPlanVersion`, `getMyPlan`, and `getLecturerPlan`.
 */
export function createPlanMock({
  scenario = 'ready',
  delayMs = 400,
  now = () => new Date(),
  planVersion = 1,
  cohort = DEFAULT_MOCK_COHORT,
  groups = DEFAULT_MOCK_GROUPS,
  calendar = WINTER_SEMESTER_2026,
  scheduleDays = SCHEDULE_DAYS,
  resolveStudentDays,
  resolveStudentProfile,
  adjustStudentOccurrences,
  lecturerId = DEFAULT_LECTURER_ID,
  lecturerName = DEFAULT_LECTURER_NAME,
  lecturerDays = buildDefaultLecturerDays(lecturerName),
}: PlanMockOptions = {}): PlanService {
  const apiSemester = toApiSemester(calendar);

  async function runScenarioGate(token: string, signal?: AbortSignal): Promise<{ ok: true } | { ok: false; error: 'unauthorized' | 'network-error' | 'unavailable' }> {
    if (!token.trim()) {
      return { ok: false, error: 'unauthorized' };
    }
    if (signal?.aborted) {
      return { ok: false, error: 'network-error' };
    }
    if (scenario === 'loading') {
      await waitPendingWithSignal(signal);
      return { ok: false, error: 'network-error' };
    }
    const waited = await waitWithSignal(delayMs, signal);
    if (waited === 'aborted') {
      return { ok: false, error: 'network-error' };
    }
    if (scenario === 'first-offline') {
      return { ok: false, error: 'network-error' };
    }
    if (scenario === 'error') {
      return { ok: false, error: 'unavailable' };
    }
    return { ok: true };
  }

  function buildStudentData(token: string, weekStart?: string): { data: MyPlanResponse; etag: string } {
    const todayIso = localIsoDate(now());
    const liveMonday = currentWeekMonday(calendar, todayIso);
    const activeDays = resolveStudentDays?.(token) ?? scheduleDays;
    const profile = resolveStudentProfile?.(token) ?? null;
    const studentCohort = profile?.cohort ?? cohort;
    const studentGroups = profile?.groups ?? groups;
    const built = buildMockOccurrencesFromSchedule(activeDays, calendar, {
      weekStart: weekStart?.trim() || undefined,
      liveMonday,
      groups: studentGroups,
    });
    const occurrences = adjustStudentOccurrences ? adjustStudentOccurrences(token, built, todayIso, calendar) : built;
    const planHash = computePlanHash({
      planVersion,
      cohortId: studentCohort.id,
      groups: studentGroups,
      semester: apiSemester,
      occurrences,
    });
    const savedAt = now().toISOString();
    const data: MyPlanResponse = {
      planVersion,
      planHash,
      savedAt,
      cohort: studentCohort,
      groups: studentGroups,
      semester: apiSemester,
      occurrences,
      personalization: {
        addedSeriesIds: [],
        hiddenSeriesIds: [],
      },
    };
    return { data, etag: `"${planHash}"` };
  }

  function buildLecturerData(weekStart?: string): LecturerPlanResponse {
    const todayIso = localIsoDate(now());
    const liveMonday = currentWeekMonday(calendar, todayIso);
    const occurrences = buildMockOccurrencesFromSchedule(lecturerDays, calendar, {
      weekStart: weekStart?.trim() || undefined,
      liveMonday,
      groups,
    });
    const planHash = computePlanHash({
      planVersion,
      lecturerId,
      occurrences,
    });
    return {
      lecturerId,
      displayName: lecturerName,
      planVersion,
      planHash,
      updatedAt: now().toISOString(),
      occurrences,
    };
  }

  return {
    async getPlanVersion(token, options?: PlanVersionOptions): Promise<PlanVersionResult> {
      const gate = await runScenarioGate(token, options?.signal);
      if (!gate.ok) {
        return gate;
      }
      const { data } = buildStudentData(token);
      return {
        ok: true,
        data: {
          cohortId: data.cohort.id,
          planVersion: data.planVersion,
          planHash: data.planHash,
          updatedAt: data.savedAt,
        },
        planVersion: data.planVersion,
        planHash: data.planHash,
      };
    },

    async getMyPlan(token, options?: GetMyPlanOptions): Promise<GetMyPlanResult> {
      const gate = await runScenarioGate(token, options?.signal);
      if (!gate.ok) {
        return gate;
      }
      const { data, etag } = buildStudentData(token, options?.weekStart);
      if (matchesIfNoneMatch(options?.ifNoneMatch, data.planHash, etag)) {
        return {
          ok: true,
          status: 'not-modified',
          etag,
          planVersion: data.planVersion,
          planHash: data.planHash,
        };
      }
      return {
        ok: true,
        status: 'ok',
        data,
        etag,
        planVersion: data.planVersion,
        planHash: data.planHash,
      };
    },

    async getLecturerPlan(token, options?: GetLecturerPlanOptions): Promise<GetLecturerPlanResult> {
      const gate = await runScenarioGate(token, options?.signal);
      if (!gate.ok) {
        return gate;
      }
      const data = buildLecturerData(options?.weekStart);
      return {
        ok: true,
        data,
        planVersion: data.planVersion,
        planHash: data.planHash,
      };
    },
  };
}

export const planService: PlanService = createPlanMock({
  scenario: scenarioFromEnv(process.env.EXPO_PUBLIC_PLAN_SCENARIO),
  // Accounts with groups picked from the plan get their week from the PK plan files, with two demo changes (SCRUM-95).
  resolveStudentDays: studentDaysForToken,
  resolveStudentProfile: studentProfileForToken,
  adjustStudentOccurrences: sampleChangesForToken,
});
