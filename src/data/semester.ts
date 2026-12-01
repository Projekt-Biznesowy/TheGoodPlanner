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
