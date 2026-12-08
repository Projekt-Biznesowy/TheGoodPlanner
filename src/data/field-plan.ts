import type { ClassKind, ScheduleClassItem, ScheduleDay } from '@/data/mock-schedule';
import type { FieldClass } from '@/services/field-plan-types';

/** Filters of the plan browser; null means "Wszystkie" / "Wszyscy". */
export interface FieldFilters {
  group: string | null;
  lecturer: string | null;
  room: string | null;
  kind: ClassKind | null;
}

export const EMPTY_FILTERS: FieldFilters = { group: null, lecturer: null, room: null, kind: null };

/** The prototype opens the browser with this lecturer picked. */
export const INITIAL_FILTERS: FieldFilters = { ...EMPTY_FILTERS, lecturer: 'dr Anna Nowak' };

const KIND_ORDER: ClassKind[] = ['lecture', 'exercise', 'lab', 'project', 'language'];

const DAY_SHORT: Record<string, string> = { mon: 'pn', tue: 'wt', wed: 'śr', thu: 'cz', fri: 'pt' };
const DAY_ORDER = ['mon', 'tue', 'wed', 'thu', 'fri'];

/** "s. 2.14" → "2.14", "aula A-1" → "A-1". */
export function roomCode(room: string): string {
  return room.replace(/^(s\.|aula)\s+/, '');
}

function minutes(time: string): number {
  const [hours, mins] = time.split(':').map(Number);
  return hours * 60 + mins;
}

function dayPrefix(dayId: string): string {
  return dayId.split('-')[0];
}

function dayIndex(dayId: string): number {
  return DAY_ORDER.indexOf(dayPrefix(dayId));
}

function byDayAndTime(a: FieldClass, b: FieldClass): number {
  return dayIndex(a.dayId) - dayIndex(b.dayId) || minutes(a.startTime) - minutes(b.startTime);
}

/** Groups of the demo student's own classes (GL1, lab L3, exercises C2); lectures are shared by GL1–GL3. */
function ownGroups(kind: ClassKind): Pick<FieldClass, 'groupLabel' | 'deanGroups'> {
  if (kind === 'lecture') {
    return { groupLabel: 'GL1–GL3', deanGroups: ['GL1', 'GL2', 'GL3'] };
  }
  if (kind === 'exercise') {
    return { groupLabel: 'GL1 · C2', deanGroups: ['GL1'] };
  }
  return { groupLabel: 'GL1 · L3', deanGroups: ['GL1'] };
}

/** The field plan: the student's current classes (with lecturers' changes) plus the classes of other groups. */
export function buildFieldPlan(days: ScheduleDay[], others: FieldClass[]): FieldClass[] {
  const mine: FieldClass[] = days.flatMap((day) =>
    day.classes.map((item) => ({
      id: item.id,
      dayId: day.id,
      startTime: item.startTime,
      endTime: item.endTime,
      kind: item.kind,
      title: item.title,
      room: item.room,
      roomCode: roomCode(item.room),
      lecturer: item.lecturer,
      ...ownGroups(item.kind),
      mine: true,
      changeNotice: item.changeNotice,
      changeKind: item.changeKind,
      cancelled: item.cancelled,
    })),
  );
  const mineIds = new Set(mine.map((item) => item.id));
  return [...mine, ...others.filter((item) => !mineIds.has(item.id))].sort(byDayAndTime);
}

export function matchesFilters(item: FieldClass, filters: FieldFilters): boolean {
  return (
    (filters.group === null || item.deanGroups.includes(filters.group)) &&
    (filters.lecturer === null || item.lecturer === filters.lecturer) &&
    (filters.room === null || item.roomCode === filters.room) &&
    (filters.kind === null || item.kind === filters.kind)
  );
}

export function filterFieldClasses(items: FieldClass[], filters: FieldFilters): FieldClass[] {
  return items.filter((item) => matchesFilters(item, filters));
}

const unique = (values: string[]) => [...new Set(values)];

/** Values the filters offer, taken from the field plan. */
export function filterOptions(items: FieldClass[]): {
  group: string[];
  lecturer: string[];
  room: string[];
  kind: ClassKind[];
} {
  return {
    group: unique(items.flatMap((item) => item.deanGroups)).sort((a, b) => a.localeCompare(b, 'pl', { numeric: true })),
    lecturer: unique(items.map((item) => item.lecturer)).sort((a, b) => a.localeCompare(b, 'pl')),
    room: unique(items.map((item) => item.roomCode)).sort((a, b) => a.localeCompare(b, 'pl', { numeric: true })),
    kind: KIND_ORDER.filter((kind) => items.some((item) => item.kind === kind)),
  };
}

export function hasActiveFilter(filters: FieldFilters): boolean {
  return filters.group !== null || filters.lecturer !== null || filters.room !== null || filters.kind !== null;
}

export function sameFilters(a: FieldFilters, b: FieldFilters): boolean {
  return a.group === b.group && a.lecturer === b.lecturer && a.room === b.room && a.kind === b.kind;
}

/**
 * Name of a saved tab: the active filter values, e.g. "GL2 · LAB".
 * Type labels come from the caller (`ClassKindLabels` in the app), so this file stays free of the theme module.
 */
export function tabLabel(filters: FieldFilters, kindLabels: Record<ClassKind, string>): string {
  const parts = [filters.group, filters.lecturer, filters.room, filters.kind ? kindLabels[filters.kind] : null].filter(
    (part): part is string => part !== null,
  );
  return parts.length > 0 ? parts.join(' · ') : 'Cały kierunek';
}

/** "N zajęć w planie kierunku" with the Polish plural (1 and 2–4 → "zajęcia", otherwise "zajęć"). */
export function fieldCountLabel(n: number): string {
  const lastDigit = n % 10;
  const lastTwo = n % 100;
  const few = n === 1 || (lastDigit >= 2 && lastDigit <= 4 && (lastTwo < 12 || lastTwo > 14));
  return `${n} ${few ? 'zajęcia' : 'zajęć'} w planie kierunku`;
}

/** Result card line: "pn 10:15 · s. 2.14 · GL1 · L3". */
export function resultMeta(item: FieldClass): string {
  const day = DAY_SHORT[item.dayId.split('-')[0]] ?? '';
  return `${day} ${item.startTime} · ${item.room} · ${item.groupLabel}`;
}

/** Card line in a saved plan tab: "s. 2.14 · GL2 · L5 · dr Anna Nowak". */
export function tabCardMeta(item: FieldClass): string {
  return `${item.room} · ${item.groupLabel} · ${item.lecturer}`;
}

export function classesForDay(items: FieldClass[], dayId: string): FieldClass[] {
  const targetPrefix = dayPrefix(dayId);
  return items.filter((item) => dayPrefix(item.dayId) === targetPrefix).sort(byDayAndTime);
}

function toPlanItem(item: FieldClass): ScheduleClassItem {
  return {
    id: item.id,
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

/** The student's plan days with the classes they added from the browser, in time order. */
export function mergeAddedIntoDays(days: ScheduleDay[], added: FieldClass[]): ScheduleDay[] {
  const extra = added.filter((item) => !item.mine);
  return days.map((day) => {
    const forDay = extra.filter((item) => item.dayId === day.id);
    if (forDay.length === 0) {
      return day;
    }
    const classes = [...day.classes, ...forDay.map(toPlanItem)].sort(
      (a, b) => minutes(a.startTime) - minutes(b.startTime),
    );
    return { ...day, classes };
  });
}
