import type { ClassRecurrence, DateRule, ScheduleClassItem } from '@/data/mock-schedule';
import type { SemesterCalendar } from '@/data/mock-semester';

/** Dates are ISO strings (YYYY-MM-DD) handled in UTC, so the device time zone never shifts a day. */

const DAY_MS = 24 * 60 * 60 * 1000;

function toTime(iso: string): number {
  const [year, month, day] = iso.split('-').map(Number);
  return Date.UTC(year, month - 1, day);
}

function toIso(time: number): string {
  return new Date(time).toISOString().slice(0, 10);
}

export function addDays(iso: string, days: number): string {
  return toIso(toTime(iso) + days * DAY_MS);
}

/** Monday = 0 … Sunday = 6. */
export function weekdayIndex(iso: string): number {
  return (new Date(toTime(iso)).getUTCDay() + 6) % 7;
}

/** Name of the day off covering the date, or null on a teaching day. */
export function dayOffLabel(calendar: SemesterCalendar, iso: string): string | null {
  const time = toTime(iso);
  const off = calendar.daysOff.find((range) => time >= toTime(range.from) && time <= toTime(range.to));
  return off ? off.label : null;
}

/** Week A or B, counted in whole weeks from the week A Monday (before or after it). */
export function weekParity(calendar: SemesterCalendar, iso: string): 'A' | 'B' {
  const monday = addDays(iso, -weekdayIndex(iso));
  const weeks = Math.round((toTime(monday) - toTime(calendar.weekAMonday)) / (7 * DAY_MS));
  return Math.abs(weeks) % 2 === 0 ? 'A' : 'B';
}

/** Every date of one weekday from the first to the last day of the semester. */
export function semesterDates(calendar: SemesterCalendar, weekday: number): string[] {
  const offset = (weekday - weekdayIndex(calendar.start) + 7) % 7;
  const dates: string[] = [];
  for (let date = addDays(calendar.start, offset); toTime(date) <= toTime(calendar.end); date = addDays(date, 7)) {
    dates.push(date);
  }
  return dates;
}

function meetsInWeek(calendar: SemesterCalendar, recurrence: ClassRecurrence | undefined, iso: string): boolean {
  if (recurrence === 'weekA') {
    return weekParity(calendar, iso) === 'A';
  }
  if (recurrence === 'weekB') {
    return weekParity(calendar, iso) === 'B';
  }
  return true;
}

function keepsDateRule(rule: DateRule | undefined, iso: string): boolean {
  if (!rule) {
    return true;
  }
  if (rule.only && !rule.only.includes(iso)) {
    return false;
  }
  if (rule.except?.includes(iso)) {
    return false;
  }
  if ((rule.from && iso < rule.from) || (rule.until && iso > rule.until)) {
    return false;
  }
  if (rule.everyOtherWeekFrom) {
    const first = mondayOf(rule.everyOtherWeekFrom);
    const weeks = Math.round((toTime(mondayOf(iso)) - toTime(first)) / (7 * DAY_MS));
    return iso >= first && weeks % 2 === 0;
  }
  return true;
}

/** Whether a class meets on a date: week A / B classes only in their week, plus the date rules from the plan file. */
export function meetsOn(
  calendar: SemesterCalendar,
  item: Pick<ScheduleClassItem, 'recurrence' | 'dates'>,
  iso: string,
): boolean {
  return meetsInWeek(calendar, item.recurrence, iso) && keepsDateRule(item.dates, iso);
}

export function mondayOf(iso: string): string {
  return addDays(iso, -weekdayIndex(iso));
}

/** Mondays of every week that has a semester day, first to last. */
export function semesterMondays(calendar: SemesterCalendar): string[] {
  const last = toTime(mondayOf(calendar.end));
  const mondays: string[] = [];
  for (let monday = mondayOf(calendar.start); toTime(monday) <= last; monday = addDays(monday, 7)) {
    mondays.push(monday);
  }
  return mondays;
}

/** The week the plan opens on: today's week, the next one at the weekend, kept inside the semester. */
export function currentWeekMonday(calendar: SemesterCalendar, today: string): string {
  const monday = weekdayIndex(today) >= 5 ? addDays(mondayOf(today), 7) : mondayOf(today);
  const first = mondayOf(calendar.start);
  const last = mondayOf(calendar.end);
  if (toTime(monday) < toTime(first)) {
    return first;
  }
  return toTime(monday) > toTime(last) ? last : monday;
}

/** Today's date on the device (local time), as an ISO date. */
export function localIsoDate(now: Date): string {
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
}
