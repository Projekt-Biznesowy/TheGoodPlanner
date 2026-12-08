import type { ClassKind, ScheduleClassItem, ScheduleDay } from '@/data/mock-schedule';
import type { SemesterCalendar } from '@/data/mock-semester';
import { dayOffLabel, meetsOn, semesterDates, weekdayIndex } from '@/data/semester';

export const PLAN_ICS_FILENAME = 'plan-zajec.ics';

/** One class meeting on one date, as it goes to the calendar file. */
export interface PlanOccurrence {
  classId: string;
  date: string;
  startTime: string;
  endTime: string;
  kind: ClassKind;
  title: string;
  room: string;
  lecturer: string;
  teamsUrl?: string;
}

interface PlanSource {
  /** The week shown in the app, with lecturers' changes (cancelled, moved, extra classes). */
  week: ScheduleDay[];
  /** The series every other week of the semester repeats. */
  base: ScheduleDay[];
  /** The series after lecturers' whole-series changes, used from the live week on (`from` is its Monday). */
  series?: { from: string; days: ScheduleDay[] };
  calendar: SemesterCalendar;
}

function minutes(time: string): number {
  const [hours, mins] = time.split(':').map(Number);
  return hours * 60 + mins;
}

function teachingDay(calendar: SemesterCalendar, date: string): boolean {
  return date >= calendar.start && date <= calendar.end && dayOffLabel(calendar, date) === null;
}

function toOccurrence(item: ScheduleClassItem, date: string): PlanOccurrence {
  return {
    classId: item.id,
    date,
    startTime: item.startTime,
    endTime: item.endTime,
    kind: item.kind,
    title: item.title,
    room: item.room,
    lecturer: item.lecturer,
    teamsUrl: item.teamsUrl,
  };
}

/**
 * Every class meeting of the semester: the shown week from the live plan (cancelled classes left out),
 * every other week from the series, week A / B by parity, days off skipped.
 */
export function planOccurrences({ week, base, series, calendar }: PlanSource): PlanOccurrence[] {
  const shownDates = new Set(week.map((day) => day.date).filter((date): date is string => Boolean(date)));
  // A Teams link belongs to the whole class series, so the one saved in the live plan goes to every meeting.
  const liveTeamsUrls = new Map(week.flatMap((day) => day.classes).map((item) => [item.id, item.teamsUrl]));
  const occurrences: PlanOccurrence[] = [];

  for (const day of week) {
    if (!day.date || !teachingDay(calendar, day.date)) {
      continue;
    }
    for (const item of day.classes) {
      if (!item.cancelled && meetsOn(calendar, item, day.date)) {
        occurrences.push(toOccurrence(item, day.date));
      }
    }
  }

  // Before the live week the series as it was; from the live week on, with whole-series changes (a cancelled series stops).
  const sources = series
    ? [
        { days: base, uses: (date: string) => date < series.from, dropCancelled: false },
        { days: series.days, uses: (date: string) => date >= series.from, dropCancelled: true },
      ]
    : [{ days: base, uses: () => true, dropCancelled: false }];

  for (const source of sources) {
    for (const day of source.days) {
      if (!day.date) {
        continue;
      }
      const dates = semesterDates(calendar, weekdayIndex(day.date)).filter(source.uses);
      for (const item of day.classes) {
        if (item.changeKind === 'extra' || (source.dropCancelled && item.cancelled)) {
          continue;
        }
        const meeting = liveTeamsUrls.has(item.id) ? { ...item, teamsUrl: liveTeamsUrls.get(item.id) } : item;
        for (const date of dates) {
          if (!shownDates.has(date) && teachingDay(calendar, date) && meetsOn(calendar, meeting, date)) {
            occurrences.push(toOccurrence(meeting, date));
          }
        }
      }
    }
  }

  return occurrences.sort(
    (a, b) => a.date.localeCompare(b.date) || minutes(a.startTime) - minutes(b.startTime) || a.classId.localeCompare(b.classId),
  );
}

const VTIMEZONE = [
  'BEGIN:VTIMEZONE',
  'TZID:Europe/Warsaw',
  'BEGIN:DAYLIGHT',
  'TZOFFSETFROM:+0100',
  'TZOFFSETTO:+0200',
  'TZNAME:CEST',
  'DTSTART:19700329T020000',
  'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU',
  'END:DAYLIGHT',
  'BEGIN:STANDARD',
  'TZOFFSETFROM:+0200',
  'TZOFFSETTO:+0100',
  'TZNAME:CET',
  'DTSTART:19701025T030000',
  'RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU',
  'END:STANDARD',
  'END:VTIMEZONE',
];

/** RFC 5545 text: backslash, semicolon, comma and new lines escaped. */
function escapeText(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
}

function utf8Length(char: string): number {
  const code = char.codePointAt(0) ?? 0;
  if (code < 0x80) {
    return 1;
  }
  if (code < 0x800) {
    return 2;
  }
  return code < 0x10000 ? 3 : 4;
}

/** Folds a line into pieces of at most 75 bytes; follow-up pieces start with a space (RFC 5545, 3.1). */
function foldLine(line: string): string {
  const pieces: string[] = [];
  let current = '';
  let bytes = 0;
  for (const char of line) {
    const size = utf8Length(char);
    const limit = pieces.length === 0 ? 75 : 74;
    if (bytes + size > limit) {
      pieces.push(current);
      current = '';
      bytes = 0;
    }
    current += char;
    bytes += size;
  }
  pieces.push(current);
  return pieces.join('\r\n ');
}

function compactDate(date: string): string {
  return date.replace(/-/g, '');
}

function localStamp(date: string, time: string): string {
  const [hours, mins] = time.split(':');
  return `${compactDate(date)}T${hours.padStart(2, '0')}${mins.padStart(2, '0')}00`;
}

function utcStamp(now: Date): string {
  return now.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
}

function eventLines(occurrence: PlanOccurrence, stamp: string, kindLabels: Record<ClassKind, string>): string[] {
  const description = [
    occurrence.lecturer ? `Prowadzący: ${occurrence.lecturer}` : '',
    occurrence.teamsUrl ? `Teams: ${occurrence.teamsUrl}` : '',
  ]
    .filter(Boolean)
    .join('\n');
  return [
    'BEGIN:VEVENT',
    `UID:${occurrence.classId}-${compactDate(occurrence.date)}@thegoodplanner`,
    `DTSTAMP:${stamp}`,
    `DTSTART;TZID=Europe/Warsaw:${localStamp(occurrence.date, occurrence.startTime)}`,
    `DTEND;TZID=Europe/Warsaw:${localStamp(occurrence.date, occurrence.endTime)}`,
    `SUMMARY:${escapeText(`${occurrence.title} (${kindLabels[occurrence.kind]})`)}`,
    `LOCATION:${escapeText(occurrence.room)}`,
    ...(description ? [`DESCRIPTION:${escapeText(description)}`] : []),
    'END:VEVENT',
  ];
}

/**
 * The student's plan for the whole semester as an iCalendar file (one event per class meeting).
 * Type labels come from the caller (`ClassKindLabels` in the app), so this file stays free of the theme module.
 */
export function buildPlanIcs(input: PlanSource & { now: Date; kindLabels: Record<ClassKind, string> }): string {
  const stamp = utcStamp(input.now);
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//TheGoodPlanner//Plan zajęć//PL',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:Plan zajęć',
    'X-WR-TIMEZONE:Europe/Warsaw',
    ...VTIMEZONE,
    ...planOccurrences(input).flatMap((occurrence) => eventLines(occurrence, stamp, input.kindLabels)),
    'END:VCALENDAR',
  ];
  return `${lines.map(foldLine).join('\r\n')}\r\n`;
}
