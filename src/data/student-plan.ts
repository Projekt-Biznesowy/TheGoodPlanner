import type { PlanGroup } from '@/data/groups';
import type { ClassKind, ScheduleClassItem, ScheduleDay } from '@/data/mock-schedule';
import type { SemesterCalendar } from '@/data/mock-semester';
import type { PlanFileClass } from '@/data/plan-classes-import';
import { readWeekMarker } from '@/data/plan-dates';
import { datedWeek } from '@/data/plan-week';
import { toMinutes } from '@/data/schedule-changes';
import { addDays } from '@/data/semester';
import type { CohortGroup } from '@/services/plan-groups-types';

/**
 * The student's week built from the classes of their cohort in the PK plan file: whole-year classes and the classes
 * of the groups they picked (SCRUM-97), as the Monday-to-Friday template the plan screens already show.
 * Week A / B and the date rules of each class decide which weeks of the semester it meets in.
 */

const LANGUAGE_GROUP = /grupa językowa|^poziom\s/i;
const LANGUAGE_SUBJECT = /^język obcy|lektorat/i;

const KINDS: Record<string, ClassKind> = {
  w: 'lecture',
  'w/c': 'lecture',
  'w+l': 'lecture',
  c: 'exercise',
  'ćw': 'exercise',
  sem: 'exercise',
  l: 'lab',
  lab: 'lab',
  p: 'project',
  proj: 'project',
  lek: 'language',
};

/** Card kind of a plan class; null for PE ("WF"), which the plan screens leave out. */
export function classKind(kind: string, group: string | null, subject: string): ClassKind | null {
  const code = kind.trim().toLowerCase();
  if (code === 'wf') {
    return null;
  }
  if (code === 'lek' || (group !== null && LANGUAGE_GROUP.test(group)) || LANGUAGE_SUBJECT.test(subject)) {
    return 'language';
  }
  return KINDS[code] ?? 'lecture';
}

const WHOLE_YEAR = /cały rocznik|wskazani uczestnicy/i;
/**
 * Electives and volunteers: the student signs up for them elsewhere, not in the group choice. PE ("gr. 3") is left
 * out by its kind (`classKind`), because the files also write some whole-year lectures for "gr. N".
 */
const NOT_CHOSEN = /obieral|ochotnik/i;

/**
 * Whether a class with this group label is the student's: whole-year classes, the picked groups, shared classes of
 * several groups when one of them is picked, and labels that are no group of the cohort (specialisation tags,
 * "grupa 22 S"), which count as whole-year so the student never loses a class.
 */
export function takesPart(group: string | null, cohortGroups: CohortGroup[], picked: PlanGroup[]): boolean {
  const label = group?.trim() ?? '';
  if (!label || WHOLE_YEAR.test(label)) {
    return true;
  }
  if (NOT_CHOSEN.test(label)) {
    return false;
  }
  const named = (item: { code: string; label: string }) => item.label === label || item.code === label;
  if (picked.some(named)) {
    return true;
  }
  if (cohortGroups.some(named)) {
    return false;
  }
  if (label.includes('+')) {
    const parts = label.split('+').map((part) => part.trim());
    if (parts.some((part) => cohortGroups.some((item) => item.code === part))) {
      return parts.some((part) => picked.some((item) => item.code === part));
    }
  }
  return true;
}

/** "07:30" → "7:30", as the demo plan writes times. */
function shortTime(time: string): string {
  return time.replace(/^0(\d:)/, '$1');
}

/** "131" → "s. 131"; rooms that already read "s. S3" or "aula …" stay; online classes read "online". */
function planRoom(row: PlanFileClass): string {
  if (row.online) {
    return 'online';
  }
  const room = row.room?.trim() ?? '';
  return !room || /^(s\.|aula)/i.test(room) ? room : `s. ${room}`;
}

/** The week marker's note and the cell's remarks, without remarks that only repeat the marker. */
function cardNote(row: PlanFileClass, markerNote: string | undefined): string | undefined {
  const remarks = row.remarks?.trim();
  const repeats = (text: string | undefined) => !!text && text.toLowerCase() === remarks?.toLowerCase();
  const parts = [markerNote, remarks && !repeats(row.week?.trim()) && !repeats(markerNote) ? remarks : undefined];
  const note = parts.filter(Boolean).join(' · ');
  return note || undefined;
}

const WHOLE_YEAR_LABEL = 'cały rocznik';

/** Group on the card: the code of a cohort group ("C2" for "C2 (GL3+GL4)"), "cały rocznik", or the plan's label. */
function cardGroup(group: string | null, cohortGroups: CohortGroup[]): string {
  const label = group?.trim() ?? '';
  if (!label || WHOLE_YEAR.test(label)) {
    return WHOLE_YEAR_LABEL;
  }
  return cohortGroups.find((item) => item.label === label || item.code === label)?.code ?? label;
}

function toClass(
  row: PlanFileClass,
  id: string,
  kind: ClassKind,
  cohortGroups: CohortGroup[],
  calendar: SemesterCalendar,
): ScheduleClassItem {
  const marker = readWeekMarker(row.week, calendar);
  const note = cardNote(row, marker.note);
  return {
    id,
    startTime: shortTime(row.start),
    endTime: shortTime(row.end),
    kind,
    title: row.subject,
    room: planRoom(row),
    lecturer: row.lecturer,
    groupLabel: cardGroup(row.group, cohortGroups),
    ...(row.online ? { remote: true } : {}),
    recurrence: marker.recurrence,
    ...(marker.dates ? { dates: marker.dates } : {}),
    ...(note ? { note } : {}),
  };
}

const DAYS = [
  { id: 'mon', shortLabel: 'Pn' },
  { id: 'tue', shortLabel: 'Wt' },
  { id: 'wed', shortLabel: 'Śr' },
  { id: 'thu', shortLabel: 'Cz' },
  { id: 'fri', shortLabel: 'Pt' },
];

/**
 * Monday to Friday of the week A that starts at `calendar.weekAMonday`, with the student's classes sorted by start.
 * A class id is `<cohortId>#<day>-<position of the row on that day in the plan file>`, so it stays the same
 * whichever groups the student picks.
 */
export function studentPlanTemplate(input: {
  cohortId: string;
  rows: PlanFileClass[];
  cohortGroups: CohortGroup[];
  picked: PlanGroup[];
  calendar: SemesterCalendar;
}): ScheduleDay[] {
  const { cohortId, rows, cohortGroups, picked, calendar } = input;
  // datedWeek fills in the day number and the full date label of each day.
  const days = datedWeek(
    DAYS.map((day, index) => ({
      ...day,
      date: addDays(calendar.weekAMonday, index),
      dayNumber: '',
      fullDateLabel: '',
      classes: [],
    })),
    calendar,
    calendar.weekAMonday,
  );
  const positions = DAYS.map(() => 0);
  const classes: ScheduleClassItem[][] = DAYS.map(() => []);
  for (const row of rows) {
    if (row.day < 0 || row.day >= DAYS.length) {
      continue;
    }
    const position = positions[row.day]++;
    const kind = classKind(row.kind, row.group, row.subject);
    if (kind === null || !takesPart(row.group, cohortGroups, picked)) {
      continue;
    }
    classes[row.day].push(toClass(row, `${cohortId}#${row.day}-${position}`, kind, cohortGroups, calendar));
  }
  return days.map((day, index) => ({
    ...day,
    classes: [...classes[index]].sort((a, b) => toMinutes(a.startTime) - toMinutes(b.startTime)),
  }));
}
