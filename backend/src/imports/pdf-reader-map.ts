import {
  generateSubjectCode,
  inferGroupKind,
  splitLecturerName,
  type ClassType,
  type GroupKind,
  type ParsedClassEntry,
  type ParsePlanResult,
  type Recurrence,
} from './plan-parser.ts';

export type PdfLayout = 'grid' | 'cards';

export type ReaderDay = 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun';
export type ReaderKind = 'lecture' | 'exercise' | 'lab' | 'project' | 'other';
export type ReaderWarningProblem =
  | 'unplaced-line'
  | 'card-without-day'
  | 'class-without-time'
  | 'unknown-week-marker';

export interface ReaderClass {
  file: string;
  page: number;
  day: ReaderDay;
  start: string;
  end: string;
  subject: string;
  kind: ReaderKind;
  group: string | null;
  room: string | null;
  lecturer: string | null;
  week: 'A' | 'B' | null;
}

export interface ReaderWarning {
  file: string;
  page: number;
  problem: ReaderWarningProblem;
  text: string;
}

export interface ReaderSuccess {
  layout: PdfLayout;
  error: null;
  classes: ReaderClass[];
  warnings: ReaderWarning[];
}

const WEEKDAY: Record<ReaderDay, number> = {
  mon: 1,
  tue: 2,
  wed: 3,
  thu: 4,
  fri: 5,
  sat: 6,
  sun: 7,
};

const CLASS_TYPE: Record<Exclude<ReaderKind, 'other'>, { type: ClassType; raw: string }> = {
  lecture: { type: 'LECTURE', raw: 'W' },
  exercise: { type: 'EXERCISE', raw: 'ćw' },
  lab: { type: 'LAB', raw: 'lab' },
  project: { type: 'PROJECT', raw: 'proj' },
};

const UNKNOWN_KIND_PROBLEM = 'Nieznany rodzaj zajęć, przyjęto wykład';

const WARNING_LABEL: Record<ReaderWarningProblem, string> = {
  'unplaced-line': 'Linia nie pasuje do żadnego pola zajęć',
  'card-without-day': 'Zajęcia przed nagłówkiem dnia, pominięto',
  'class-without-time': 'Zajęcia bez godzin, pominięto',
  'unknown-week-marker': 'Nieznany znacznik tygodnia, przyjęto każdy tydzień',
};

const WEEK: Record<'A' | 'B', { recurrence: Recurrence; note: string }> = {
  A: { recurrence: 'WEEK_A', note: 'Tydzień A' },
  B: { recurrence: 'WEEK_B', note: 'Tydzień B' },
};

const ONLINE_ROOM = 'ONLINE';

export type DisplayNames = ReadonlyMap<string, string>;

function formatPdfIssue(file: string, page: number, problem: string, text: string): string {
  return `${file} · s. ${page} · ${problem} · ${text}`;
}

function lecturerNames(
  display: string | null,
  layout: PdfLayout,
): Pick<ParsedClassEntry, 'lecturerDisplayName' | 'lecturerFirstName' | 'lecturerLastName'> {
  if (!display) {
    return { lecturerDisplayName: null, lecturerFirstName: null, lecturerLastName: null };
  }
  if (layout === 'grid') {
    return { lecturerDisplayName: display, lecturerFirstName: null, lecturerLastName: display };
  }
  const { firstName, lastName } = splitLecturerName(display, 'inf');
  return {
    lecturerDisplayName: display,
    lecturerFirstName: firstName || null,
    lecturerLastName: lastName || null,
  };
}

export function mapReaderOutput(
  output: ReaderSuccess,
  displayNames: DisplayNames = new Map(),
): ParsePlanResult {
  const shownName = (file: string) => displayNames.get(file) ?? file;
  const warnings: string[] = [];
  const entries: ParsedClassEntry[] = [];
  const groups = new Map<string, { code: string; kind: GroupKind; parentCode: string | null }>();

  for (const item of output.classes) {
    const known = item.kind === 'other' ? null : CLASS_TYPE[item.kind];
    const classType: ClassType = known ? known.type : 'LECTURE';
    if (!known) {
      warnings.push(formatPdfIssue(shownName(item.file), item.page, UNKNOWN_KIND_PROBLEM, item.subject));
    }

    const groupCode = item.group;
    const groupKind = groupCode ? inferGroupKind(groupCode, known ? classType : 'PROJECT') : null;
    if (groupCode && groupKind && !groups.has(groupCode)) {
      groups.set(groupCode, { code: groupCode, kind: groupKind, parentCode: null });
    }

    const online = item.room === ONLINE_ROOM;
    const week = item.week ? WEEK[item.week] : null;

    entries.push({
      row: item.page,
      weekday: WEEKDAY[item.day],
      subjectName: item.subject,
      subjectCode: generateSubjectCode(item.subject),
      ...lecturerNames(item.lecturer, output.layout),
      classType,
      classTypeRaw: known ? known.raw : '?',
      groupCode,
      parentGroupCode: null,
      groupKind,
      roomCode: online ? null : item.room,
      deliveryMode: online ? 'ONLINE' : 'IN_PERSON',
      startTime: item.start,
      endTime: item.end,
      recurrence: week ? week.recurrence : 'WEEKLY',
      recurrenceNote: week ? week.note : null,
    });
  }

  for (const warning of output.warnings) {
    warnings.push(
      formatPdfIssue(shownName(warning.file), warning.page, WARNING_LABEL[warning.problem], warning.text),
    );
  }

  return { format: 'pdf', entries, errors: [], warnings, groups: [...groups.values()] };
}
