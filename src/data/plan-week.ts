import type { ScheduleClassItem, ScheduleDay } from '@/data/mock-schedule';
import type { SemesterCalendar } from '@/data/mock-semester';
import { addDays, dayOffLabel, meetsOn, weekdayIndex, weekParity } from '@/data/semester';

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
];

const WEEKDAYS = ['Poniedziałek', 'Wtorek', 'Środa', 'Czwartek', 'Piątek', 'Sobota', 'Niedziela'];

function dayOfMonth(iso: string): number {
  return Number(iso.slice(8, 10));
}

function monthName(iso: string): string {
  return MONTHS_GENITIVE[Number(iso.slice(5, 7)) - 1];
}

/** "9–13 listopada · tydzień A", or "30 listopada – 4 grudnia · tydzień B" across two months. */
export function weekLabel(calendar: SemesterCalendar, monday: string): string {
  const friday = addDays(monday, 4);
  const range =
    monthName(monday) === monthName(friday)
      ? `${dayOfMonth(monday)}–${dayOfMonth(friday)} ${monthName(friday)}`
      : `${dayOfMonth(monday)} ${monthName(monday)} – ${dayOfMonth(friday)} ${monthName(friday)}`;
  return `${range} · tydzień ${weekParity(calendar, monday)}`;
}

function inSemester(calendar: SemesterCalendar, iso: string): boolean {
  return iso >= calendar.start && iso <= calendar.end;
}

function moveDay(day: ScheduleDay, calendar: SemesterCalendar, monday: string): ScheduleDay {
  const date = day.date ? addDays(monday, weekdayIndex(day.date)) : undefined;
  if (!date) {
    return day;
  }
  return {
    ...day,
    date,
    dayNumber: String(dayOfMonth(date)),
    fullDateLabel: `${WEEKDAYS[weekdayIndex(date)]}, ${dayOfMonth(date)} ${monthName(date)}`,
    classes: inSemester(calendar, date) ? day.classes.filter((item) => meetsOn(calendar, item, date)) : [],
  };
}

/** Text under a class title: room, plan-browser group, lecturer and the plan file's note, empty parts left out. */
export function classMeta(item: ScheduleClassItem): string {
  return [item.room, item.groupLabel, item.lecturer, item.note].filter(Boolean).join(' · ');
}

/** Line under the TERAZ title: room, lecturer and time, empty parts left out. */
export function runningMeta(item: ScheduleClassItem): string {
  return [item.room, item.lecturer, `${item.startTime}–${item.endTime}`].filter(Boolean).join(' · ');
}

/** The live plan moved to the week of `monday`: lecturers' changes kept, week A / B and semester bounds applied. */
export function datedWeek(template: ScheduleDay[], calendar: SemesterCalendar, monday: string): ScheduleDay[] {
  return template.map((day) => moveDay(day, calendar, monday));
}

/**
 * Any other week of the semester, from the series: no extra classes, no cancelled series and no one-time change marks.
 * A Teams link belongs to the whole series, so it comes from the live plan.
 */
export function seriesWeek(
  base: ScheduleDay[],
  live: ScheduleDay[],
  calendar: SemesterCalendar,
  monday: string,
): ScheduleDay[] {
  const liveTeamsUrls = new Map(live.flatMap((day) => day.classes).map((item) => [item.id, item.teamsUrl]));
  const series = base.map(({ hasNoticeDot: _notice, ...day }) => ({
    ...day,
    classes: day.classes
      .filter((item) => item.changeKind !== 'extra' && !item.cancelled)
      .map(({ changeKind: _kind, changeNotice: _text, cancelled: _cancelled, ...item }) =>
        liveTeamsUrls.has(item.id) ? { ...item, teamsUrl: liveTeamsUrls.get(item.id) } : item,
      ),
  }));
  return datedWeek(series, calendar, monday);
}

/**
 * The days of the week of `monday`: the live plan for the live week, the series changed by lecturers
 * for later weeks, and the series from before those changes for earlier weeks.
 */
export function browsedWeek(input: {
  live: ScheduleDay[];
  base: ScheduleDay[];
  series: ScheduleDay[];
  calendar: SemesterCalendar;
  liveMonday: string;
  monday: string;
}): ScheduleDay[] {
  const { live, base, series, calendar, liveMonday, monday } = input;
  if (monday === liveMonday) {
    return live;
  }
  return seriesWeek(monday > liveMonday ? series : base, live, calendar, monday);
}

export interface RunningClass {
  item: ScheduleClassItem;
  remainingMinutes: number;
  /** Share of the class already gone, 0 to 1. */
  progress: number;
}

function minutes(time: string): number {
  const [hours, mins] = time.split(':').map(Number);
  return hours * 60 + mins;
}

/** The class taking place at `minutesNow` (minutes after midnight), or null; nothing runs on a day off. */
export function runningClass(day: ScheduleDay, minutesNow: number, calendar: SemesterCalendar): RunningClass | null {
  if (day.date && dayOffLabel(calendar, day.date)) {
    return null;
  }
  const item = day.classes.find(
    (entry) => !entry.cancelled && minutes(entry.startTime) <= minutesNow && minutesNow < minutes(entry.endTime),
  );
  if (!item) {
    return null;
  }
  const start = minutes(item.startTime);
  const end = minutes(item.endTime);
  return { item, remainingMinutes: end - minutesNow, progress: (minutesNow - start) / (end - start) };
}
