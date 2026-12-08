import type { ClassRecurrence, DateRule } from '@/data/mock-schedule';
import type { SemesterCalendar } from '@/data/mock-semester';
import { addDays, semesterMondays } from '@/data/semester';

/**
 * Week markers of the PK plan files ("co tydz.", "A", "B; bez 13.10, 20.10", "12.11, 19.11", "I połowa",
 * "co 2 tygodnie od 5.10") read as the week A / B and the date rules of a class.
 * A marker with no clear rule ("co 2 tygodnie", "zamiennie") meets every week and is shown on the card,
 * so the student never loses a class.
 */
export interface WeekMarker {
  recurrence: ClassRecurrence;
  dates?: DateRule;
  /** Shown on the card next to the room and lecturer. */
  note?: string;
}

const DATE = /^(\d{1,2})\.(\d{1,2})(?:\.(\d{4}))?$/;

/** "07.10" or "19.01.2027" as an ISO date; without a year, August to December is the first year of a winter semester. */
function isoDate(token: string, calendar: SemesterCalendar): string | null {
  const match = token.trim().match(DATE);
  if (!match) {
    return null;
  }
  const [, day, month, givenYear] = match;
  const startYear = Number(calendar.start.slice(0, 4));
  const endYear = Number(calendar.end.slice(0, 4));
  // A winter semester runs into the next year; a summer semester stays in one year.
  const year = givenYear ? Number(givenYear) : Number(month) >= 8 ? startYear : endYear;
  return `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
}

/** "07.10, 14.10, 21.10" as ISO dates, or null when any part is not a date. */
function dateList(text: string, calendar: SemesterCalendar): string[] | null {
  const dates = text.split(',').map((token) => isoDate(token, calendar));
  return dates.every((date): date is string => date !== null) ? dates : null;
}

/** First day of the second half of the semester: the Monday after the first half of its weeks. */
function secondHalfStart(calendar: SemesterCalendar): string {
  const mondays = semesterMondays(calendar);
  return mondays[Math.ceil(mondays.length / 2)] ?? addDays(mondays[mondays.length - 1] ?? calendar.start, 7);
}

export function readWeekMarker(text: string | null, calendar: SemesterCalendar): WeekMarker {
  const marker = text?.trim() ?? '';
  if (!marker || /^co tydz\.?$/i.test(marker)) {
    return { recurrence: 'weekly' };
  }

  const parity = marker.match(/^([AB])(?:\s*;\s*bez\s+(.+))?$/);
  if (parity) {
    const recurrence: ClassRecurrence = parity[1] === 'A' ? 'weekA' : 'weekB';
    if (!parity[2]) {
      return { recurrence };
    }
    const except = dateList(parity[2], calendar);
    return except ? { recurrence, dates: { except } } : { recurrence, note: marker };
  }

  const without = marker.match(/^bez\s+(.+)$/i);
  const except = without ? dateList(without[1], calendar) : null;
  if (except) {
    return { recurrence: 'weekly', dates: { except } };
  }

  const only = dateList(marker, calendar);
  if (only) {
    return { recurrence: 'weekly', dates: { only } };
  }

  if (/^I\s+połowa/i.test(marker)) {
    const until = addDays(secondHalfStart(calendar), -1);
    return { recurrence: 'weekly', dates: { until }, note: marker === 'I połowa' ? 'I połowa semestru' : marker };
  }
  if (/^II\s+połowa/i.test(marker)) {
    const from = secondHalfStart(calendar);
    return { recurrence: 'weekly', dates: { from }, note: marker === 'II połowa' ? 'II połowa semestru' : marker };
  }

  const biweekly = marker.match(/^co 2 tygodnie od\s+(\S+)$/i);
  const firstWeek = biweekly ? isoDate(biweekly[1], calendar) : null;
  if (firstWeek) {
    return { recurrence: 'weekly', dates: { everyOtherWeekFrom: firstWeek }, note: 'co 2 tygodnie' };
  }

  return { recurrence: 'weekly', note: marker };
}
