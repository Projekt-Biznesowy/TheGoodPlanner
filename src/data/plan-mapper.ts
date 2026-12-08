import {
  type PlanSyncStatus,
  type PlanViewState,
  planViewState,
  shownSync,
} from '@/data/day-plan';
import type {
  ChangeKind,
  ClassKind,
  ClassRecurrence,
  ScheduleClassItem,
  ScheduleDay,
} from '@/data/mock-schedule';
import { type DayOff, type SemesterCalendar as UiSemesterCalendar, WINTER_SEMESTER_2026 } from '@/data/mock-semester';
import {
  plannedAdditions,
  type SavedTab,
  type UserPlanPersonalization,
} from '@/data/plan-personalization';
import { toMinutes } from '@/data/schedule-changes';
import { addDays, currentWeekMonday, mondayOf, weekdayIndex } from '@/data/semester';
import type { FieldClass } from '@/services/field-plan-types';
import type {
  ClassType,
  CohortInfo,
  DeliveryMode,
  GroupChoiceCodes,
  LecturerPlanResponse,
  MyPlanPersonalization,
  MyPlanResponse,
  PlanChangeKind,
  PlanError,
  PlanOccurrence,
  Recurrence,
  SemesterCalendar as ApiSemesterCalendar,
} from '@/services/plan-types';

/**
 * Pure mappers from OpenAPI plan payloads (`SCRUM-83`) to UI schedule models,
 * personalization overlay (AC3), and repository view/stale state derivation.
 */

export interface PlanScheduleClassItem extends ScheduleClassItem {
  seriesId?: string;
}

export interface PlanScheduleDay extends ScheduleDay {
  classes: PlanScheduleClassItem[];
}

export interface MappedMyPlan {
  days: PlanScheduleDay[];
  calendar: UiSemesterCalendar;
  weekMonday: string;
  groupsLabel: string;
  planVersion: number;
  planHash: string;
  savedAt: string;
  cohort: CohortInfo;
  groups: GroupChoiceCodes;
  serverPersonalization: MyPlanPersonalization;
}

export interface MappedLecturerPlan {
  days: PlanScheduleDay[];
  calendar: UiSemesterCalendar;
  weekMonday: string;
  lecturerId: string;
  displayName: string;
  planVersion: number;
  planHash: string;
  updatedAt: string;
}

export const API_CLASS_TYPE_TO_KIND: Record<ClassType, ClassKind> = {
  LECTURE: 'lecture',
  EXERCISE: 'exercise',
  LAB: 'lab',
  PROJECT: 'project',
  SEMINAR: 'exercise',
  LANGUAGE: 'language',
  PE: 'exercise',
  LECTURE_LAB: 'lecture',
  LECTURE_EXERCISE: 'lecture',
};

export const API_CHANGE_KIND_TO_UI: Record<PlanChangeKind, ChangeKind> = {
  ROOM_CHANGE: 'room',
  TIME_CHANGE: 'time',
  CANCELLATION: 'cancellation',
  EXTRA_CLASS: 'extra',
};

export const API_RECURRENCE_TO_UI: Record<Recurrence, ClassRecurrence | undefined> = {
  WEEKLY: 'weekly',
  WEEK_A: 'weekA',
  WEEK_B: 'weekB',
  SELECTED_DATES: undefined,
};

const DEFAULT_CHANGE_NOTICES: Record<ChangeKind, string> = {
  room: 'Zmiana sali',
  time: 'Zmiana terminu',
  cancellation: 'Odwołane przez prowadzącego',
  extra: 'Zajęcia dodatkowe',
};

const DAY_DEFS = [
  { id: 'mon', shortLabel: 'Pn', fullName: 'Poniedziałek' },
  { id: 'tue', shortLabel: 'Wt', fullName: 'Wtorek' },
  { id: 'wed', shortLabel: 'Śr', fullName: 'Środa' },
  { id: 'thu', shortLabel: 'Cz', fullName: 'Czwartek' },
  { id: 'fri', shortLabel: 'Pt', fullName: 'Piątek' },
  { id: 'sat', shortLabel: 'Sb', fullName: 'Sobota' },
  { id: 'sun', shortLabel: 'Nd', fullName: 'Niedziela' },
] as const;

const MONTHS_GENITIVE = [
  'stycznia',
  'lutego',
  'marca',
  'kwietnia',
  'maja',
  'czerwca',
  'lipca',
  'sierpnia',
  'września',
  'października',
  'listopada',
  'grudnia',
] as const;

export function mapClassType(kind: ClassType): ClassKind {
  return API_CLASS_TYPE_TO_KIND[kind];
}

export function mapChangeKind(kind: PlanChangeKind): ChangeKind {
  return API_CHANGE_KIND_TO_UI[kind];
}

export function mapRecurrence(recurrence: Recurrence): ClassRecurrence | undefined {
  return API_RECURRENCE_TO_UI[recurrence];
}

function formatShortTime(time: string): string {
  return time.trim().replace(/^0(\d:)/, '$1');
}

function formatInPersonRoom(roomCode: string): string {
  const trimmed = roomCode.trim();
  if (!trimmed) {
    return '';
  }
  return /^\d/.test(trimmed) ? `s. ${trimmed}` : trimmed;
}

function formatRoom(roomCode: string, deliveryMode: DeliveryMode): string {
  const trimmed = roomCode.trim();
  if (deliveryMode === 'ONLINE') {
    if (!trimmed || /^(zdalnie|online)$/i.test(trimmed)) {
      return 'Zdalnie';
    }
    return formatInPersonRoom(trimmed);
  }
  return formatInPersonRoom(trimmed);
}

function formatFullDateLabel(isoDate: string, weekdayIdx: number): string {
  const dayDef = DAY_DEFS[weekdayIdx] ?? DAY_DEFS[0];
  const dayNumber = Number(isoDate.slice(8, 10));
  const monthName = MONTHS_GENITIVE[Number(isoDate.slice(5, 7)) - 1] ?? '';
  return `${dayDef.fullName}, ${dayNumber} ${monthName}`;
}

function dayPrefix(dayId: string): string {
  return dayId.split('-')[0];
}

/** Formats student group header from OpenAPI `GroupChoiceCodes`. */
export function formatGroupsLabel(groups: GroupChoiceCodes): string {
  const dean = groups.deanGroup.trim();
  if (!dean) {
    return '';
  }
  const lab = groups.labGroup?.trim();
  if (lab) {
    return `Z Twoich grup: ${dean} · lab ${lab}`;
  }
  const exercise = groups.exerciseGroup?.trim();
  if (exercise) {
    return `Z Twoich grup: ${dean} · ćw. ${exercise}`;
  }
  return `Z Twoich grup: ${dean}`;
}

/** Converts OpenAPI `SemesterCalendar` into the UI `SemesterCalendar`, merging adjacent days off with identical labels. */
export function mapSemesterCalendar(calendar: ApiSemesterCalendar): UiSemesterCalendar {
  const sorted = [...calendar.daysOff].sort((a, b) => a.date.localeCompare(b.date));
  const daysOff: DayOff[] = [];
  for (const entry of sorted) {
    const label = entry.label.trim();
    const prev = daysOff[daysOff.length - 1];
    if (prev && prev.label === label && (prev.to === entry.date || addDays(prev.to, 1) === entry.date)) {
      prev.to = entry.date;
    } else {
      daysOff.push({ from: entry.date, to: entry.date, label });
    }
  }
  return {
    start: calendar.startDate,
    end: calendar.endDate,
    weekAMonday: calendar.weekAStart,
    daysOff,
  };
}

/** Converts one OpenAPI `PlanOccurrence` into a `PlanScheduleClassItem`, retaining `seriesId`. */
export function mapPlanOccurrence(occurrence: PlanOccurrence): PlanScheduleClassItem {
  const recurrence = mapRecurrence(occurrence.recurrence);
  const teamsUrl = occurrence.teamsLink?.trim();
  const groupLabel = occurrence.groupLabel.trim();

  let changeKind: ChangeKind | undefined;
  let changeNotice: string | undefined;
  let cancelled = occurrence.status === 'CANCELLED';

  if (occurrence.changeNotice) {
    changeKind = mapChangeKind(occurrence.changeNotice.kind);
    const comment = occurrence.changeNotice.comment?.trim();
    changeNotice = comment || DEFAULT_CHANGE_NOTICES[changeKind];
    if (changeKind === 'cancellation') {
      cancelled = true;
    }
  } else if (cancelled) {
    changeKind = 'cancellation';
    changeNotice = DEFAULT_CHANGE_NOTICES.cancellation;
  }

  return {
    id: occurrence.id,
    seriesId: occurrence.seriesId,
    startTime: formatShortTime(occurrence.startTime),
    endTime: formatShortTime(occurrence.endTime),
    kind: mapClassType(occurrence.kind),
    title: occurrence.subjectName,
    room: formatRoom(occurrence.roomCode, occurrence.deliveryMode),
    lecturer: occurrence.lecturerName,
    ...(groupLabel ? { groupLabel } : {}),
    ...(occurrence.deliveryMode === 'ONLINE' ? { remote: true } : {}),
    ...(teamsUrl ? { teamsUrl } : {}),
    ...(recurrence ? { recurrence } : {}),
    ...(changeKind ? { changeKind } : {}),
    ...(changeNotice ? { changeNotice } : {}),
    ...(cancelled ? { cancelled: true } : {}),
  };
}

/** Groups occurrences for the week starting on `weekMonday` into `PlanScheduleDay[]` (Mon–Fri, plus Sat/Sun if present). */
export function mapOccurrencesToWeekDays(
  occurrences: readonly PlanOccurrence[],
  weekMonday: string,
): PlanScheduleDay[] {
  const weekDates = DAY_DEFS.map((_, index) => addDays(weekMonday, index));
  const dateSet = new Set(weekDates);
  const byDate = new Map<string, PlanScheduleClassItem[]>();

  for (const occurrence of occurrences) {
    if (!dateSet.has(occurrence.date)) {
      continue;
    }
    const bucket = byDate.get(occurrence.date);
    const mapped = mapPlanOccurrence(occurrence);
    if (bucket) {
      bucket.push(mapped);
    } else {
      byDate.set(occurrence.date, [mapped]);
    }
  }

  const hasSaturday = (byDate.get(weekDates[5])?.length ?? 0) > 0;
  const hasSunday = (byDate.get(weekDates[6])?.length ?? 0) > 0;
  const visibleCount = hasSunday ? 7 : hasSaturday ? 6 : 5;

  return DAY_DEFS.slice(0, visibleCount).map((dayDef, index) => {
    const date = weekDates[index];
    const classes = [...(byDate.get(date) ?? [])].sort(
      (a, b) => toMinutes(a.startTime) - toMinutes(b.startTime) || a.id.localeCompare(b.id),
    );
    const hasNoticeDot = classes.some((item) => Boolean(item.changeKind || item.changeNotice || item.cancelled));
    return {
      id: dayDef.id,
      date,
      shortLabel: dayDef.shortLabel,
      dayNumber: String(Number(date.slice(8, 10))),
      fullDateLabel: formatFullDateLabel(date, weekdayIndex(date)),
      ...(hasNoticeDot ? { hasNoticeDot: true } : {}),
      classes,
    };
  });
}

export function mapMyPlanResponse(
  response: MyPlanResponse,
  options?: { weekMonday?: string; today?: string },
): MappedMyPlan {
  const calendar = mapSemesterCalendar(response.semester);
  const referenceDate = options?.today ?? response.savedAt.slice(0, 10);
  const weekMonday = options?.weekMonday ?? currentWeekMonday(calendar, referenceDate);

  return {
    days: mapOccurrencesToWeekDays(response.occurrences, weekMonday),
    calendar,
    weekMonday,
    groupsLabel: formatGroupsLabel(response.groups),
    planVersion: response.planVersion,
    planHash: response.planHash,
    savedAt: response.savedAt,
    cohort: response.cohort,
    groups: response.groups,
    serverPersonalization: response.personalization,
  };
}

/**
 * Derives a fallback semester calendar for `LecturerPlanResponse` (which omits `semester` in `contract/openapi.yaml`).
 * Keeps `WINTER_SEMESTER_2026` (including `daysOff` and `weekAMonday`) when all occurrences fall inside it;
 * otherwise builds a Monday-to-Sunday calendar covering the occurrence date span so future semesters are never clamped away.
 */
export function deriveLecturerCalendar(
  occurrences: readonly PlanOccurrence[],
  fallback: UiSemesterCalendar = WINTER_SEMESTER_2026,
): UiSemesterCalendar {
  const dates = occurrences
    .map((item) => item.date.trim())
    .filter((date) => /^\d{4}-\d{2}-\d{2}$/.test(date));
  if (dates.length === 0) {
    return fallback;
  }

  let minDate = dates[0];
  let maxDate = dates[0];
  for (let i = 1; i < dates.length; i++) {
    if (dates[i] < minDate) {
      minDate = dates[i];
    }
    if (dates[i] > maxDate) {
      maxDate = dates[i];
    }
  }

  if (minDate >= fallback.start && maxDate <= fallback.end) {
    return fallback;
  }

  const start = mondayOf(minDate);
  const end = addDays(mondayOf(maxDate), 6);
  return {
    start,
    end,
    weekAMonday: start,
    daysOff: [],
  };
}

export function mapLecturerPlanResponse(
  response: LecturerPlanResponse,
  options?: { calendar?: UiSemesterCalendar; weekMonday?: string; today?: string },
): MappedLecturerPlan {
  const calendar = options?.calendar ?? deriveLecturerCalendar(response.occurrences);
  const referenceDate = options?.today ?? response.updatedAt.slice(0, 10);
  const weekMonday = options?.weekMonday ?? currentWeekMonday(calendar, referenceDate);

  return {
    days: mapOccurrencesToWeekDays(response.occurrences, weekMonday),
    calendar,
    weekMonday,
    lecturerId: response.lecturerId,
    displayName: response.displayName,
    planVersion: response.planVersion,
    planHash: response.planHash,
    updatedAt: response.updatedAt,
  };
}

/** Matches a class against hidden ids by either `id` or `seriesId`. */
export function isClassHidden(
  item: Pick<PlanScheduleClassItem, 'id' | 'seriesId'>,
  hiddenIds: readonly string[],
): boolean {
  if (hiddenIds.includes(item.id)) {
    return true;
  }
  return item.seriesId !== undefined && hiddenIds.includes(item.seriesId);
}

/**
 * Returns the hidden `item.id` values within `day` for `dayContent` compatibility when hiding was recorded by `seriesId`.
 */
export function hiddenIdsForDay(day: PlanScheduleDay, hiddenIds: readonly string[]): string[] {
  const matched = day.classes.filter((item) => isClassHidden(item, hiddenIds)).map((item) => item.id);
  return [...new Set([...hiddenIds, ...matched])];
}

function fieldClassToPlanItem(item: FieldClass): PlanScheduleClassItem {
  return {
    id: item.id,
    seriesId: item.id,
    startTime: item.startTime,
    endTime: item.endTime,
    kind: item.kind,
    title: item.title,
    room: item.room,
    lecturer: item.lecturer,
    changeNotice: item.changeNotice,
    changeKind: item.changeKind,
    cancelled: item.cancelled,
    groupLabel: item.groupLabel,
  };
}

export interface PersonalizationOverlayInput {
  days: readonly PlanScheduleDay[];
  personalization: UserPlanPersonalization;
  fieldClasses?: readonly FieldClass[];
  serverHiddenSeriesIds?: readonly string[];
}

export interface PersonalizedPlanResult {
  days: PlanScheduleDay[];
  unfilteredDays: PlanScheduleDay[];
  effectiveHiddenIds: string[];
  tabs: SavedTab[];
}

/**
 * Overlays user personalization (`addedClasses`, `hiddenClassIds` matched by `seriesId` and `id`, and saved `tabs`)
 * on top of an official/reloaded plan without mutating the official plan.
 */
export function applyPersonalizationOverlay({
  days,
  personalization,
  fieldClasses = [],
  serverHiddenSeriesIds = [],
}: PersonalizationOverlayInput): PersonalizedPlanResult {
  const effectiveHiddenIds = [...new Set([...(personalization.hiddenClassIds ?? []), ...serverHiddenSeriesIds])];
  const additions = plannedAdditions(personalization.addedClasses, [...fieldClasses]);

  const unfilteredDays: PlanScheduleDay[] = days.map((day) => {
    const dayPrefixKey = dayPrefix(day.id);
    const matchingAdditions = additions.filter((item) => {
      if (item.dayId !== day.id && dayPrefix(item.dayId) !== dayPrefixKey) {
        return false;
      }
      return !day.classes.some((existing) => existing.id === item.id || existing.seriesId === item.id);
    });

    if (matchingAdditions.length === 0) {
      return { ...day, classes: [...day.classes] };
    }

    const classes = [...day.classes, ...matchingAdditions.map(fieldClassToPlanItem)].sort(
      (a, b) => toMinutes(a.startTime) - toMinutes(b.startTime) || a.id.localeCompare(b.id),
    );
    return { ...day, classes };
  });

  const filteredDays: PlanScheduleDay[] = unfilteredDays.map((day) => ({
    ...day,
    classes: day.classes.filter((item) => !isClassHidden(item, effectiveHiddenIds)),
  }));

  return {
    days: filteredDays,
    unfilteredDays,
    effectiveHiddenIds,
    tabs: [...personalization.tabs],
  };
}

export interface PlanVersionRef {
  planVersion?: number | null;
  planHash?: string | null;
}

/** Returns true when remote metadata differs from the locally cached version or hash. */
export function isPlanVersionOutdated(local: PlanVersionRef | null, remote: PlanVersionRef | null): boolean {
  if (!remote) {
    return false;
  }
  const hasRemoteVersion = remote.planVersion !== undefined && remote.planVersion !== null;
  const hasRemoteHash = typeof remote.planHash === 'string' && remote.planHash.length > 0;
  if (!hasRemoteVersion && !hasRemoteHash) {
    return false;
  }
  if (!local) {
    return true;
  }
  if (hasRemoteHash && local.planHash && remote.planHash !== local.planHash) {
    return true;
  }
  if (hasRemoteVersion && local.planVersion !== undefined && local.planVersion !== null) {
    return remote.planVersion !== local.planVersion;
  }
  return hasRemoteHash && !local.planHash;
}

/** Prefers `lastSyncedAt` (updated on 200 and 304) for `OfflineBanner`, falling back to server `savedAt`. */
export function resolveBannerTimestamp(input: {
  lastSyncedAt?: string | null;
  savedAt?: string | null;
}): string | null {
  const synced = input.lastSyncedAt?.trim();
  if (synced) {
    return synced;
  }
  const saved = input.savedAt?.trim();
  return saved || null;
}

export type PlanStaleReason = 'version-mismatch' | 'refresh-failed' | null;

export interface PlanRepositoryStateInput {
  sync: PlanSyncStatus;
  savedAt: string | null;
  lastSyncedAt?: string | null;
  isOffline: boolean;
  retrying?: boolean;
  fromOffline?: boolean;
  localPlanVersion?: number | null;
  localPlanHash?: string | null;
  remotePlanVersion?: number | null;
  remotePlanHash?: string | null;
  errorCode?: PlanError | null;
}

export interface PlanRepositoryViewState {
  effectiveSync: PlanSyncStatus;
  viewState: PlanViewState;
  bannerTimestamp: string | null;
  isStale: boolean;
  staleReason: PlanStaleReason;
  needsGroupChoice: boolean;
  lecturerNotLinked: boolean;
}

/** Derives UI view state, `OfflineBanner` timestamp, and stale warning flags for `PlanRepository`. */
export function derivePlanRepositoryState(input: PlanRepositoryStateInput): PlanRepositoryViewState {
  const effectiveSync = shownSync(
    { sync: input.sync, fromOffline: Boolean(input.fromOffline) },
    input.isOffline,
  );
  const bannerTimestamp = resolveBannerTimestamp({
    lastSyncedAt: input.lastSyncedAt,
    savedAt: input.savedAt,
  });
  const viewState = planViewState({
    sync: effectiveSync,
    savedAt: bannerTimestamp,
    isOffline: input.isOffline,
    retrying: input.retrying,
  });

  const versionMismatch =
    bannerTimestamp !== null &&
    isPlanVersionOutdated(
      { planVersion: input.localPlanVersion, planHash: input.localPlanHash },
      { planVersion: input.remotePlanVersion, planHash: input.remotePlanHash },
    );

  let staleReason: PlanStaleReason = null;
  if (bannerTimestamp !== null) {
    if (versionMismatch && (input.isOffline || viewState === 'error')) {
      staleReason = 'version-mismatch';
    } else if (viewState === 'error') {
      staleReason = 'refresh-failed';
    }
  }

  return {
    effectiveSync,
    viewState,
    bannerTimestamp,
    isStale: staleReason !== null,
    staleReason,
    needsGroupChoice: input.errorCode === 'groups-not-chosen',
    lecturerNotLinked: input.errorCode === 'lecturer-not-linked',
  };
}
