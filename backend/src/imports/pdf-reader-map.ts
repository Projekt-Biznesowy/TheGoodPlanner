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
export type ReaderKind = 'lecture' | 'exercise' | 'lab' | 'project' | 'language' | 'other';
export type ReaderWarningProblem =
  | 'unplaced-line'
  | 'card-without-day'
  | 'class-without-time'
  | 'unknown-week-marker'
  | 'unread-page';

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
  problem: string;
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
  language: { type: 'LANGUAGE', raw: 'lek' },
};

const UNKNOWN_KIND_PROBLEM = 'Nieznany rodzaj zajęć, przyjęto wykład';

const WARNING_LABEL: Record<ReaderWarningProblem, string> = {
  'unplaced-line': 'Linia nie pasuje do żadnego pola zajęć',
  'card-without-day': 'Zajęcia przed nagłówkiem dnia, pominięto',
  'class-without-time': 'Zajęcia bez godzin, pominięto',
  'unknown-week-marker': 'Nieznany znacznik tygodnia, przyjęto każdy tydzień',
  'unread-page': 'Strona bez siatki planu, pominięto',
};

export const NO_CLASSES_READ = 'Nie odczytano żadnych zajęć z pliku';

const READER_KINDS = new Set<string>(['lecture', 'exercise', 'lab', 'project', 'language', 'other']);
const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

export type ReaderOutputCheck =
  | { ok: true; output: ReaderSuccess }
  | { ok: false; reason: 'shape' | 'class'; detail: string };

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isOptionalText(value: unknown): boolean {
  return value === null || typeof value === 'string';
}

function classProblem(item: unknown): string | null {
  if (!isObject(item)) return 'class is not an object';
  if (typeof item.file !== 'string' || !Number.isInteger(item.page)) return 'class without file or page';
  if (typeof item.day !== 'string' || !Object.hasOwn(WEEKDAY, item.day)) return `day ${String(item.day)}`;
  if (typeof item.start !== 'string' || typeof item.end !== 'string' || !HHMM.test(item.start) || !HHMM.test(item.end)) {
    return `time ${String(item.start)}-${String(item.end)}`;
  }
  if (item.start >= item.end) return `time ${item.start}-${item.end}`;
  if (typeof item.subject !== 'string' || !item.subject.trim()) return 'empty subject';
  if (typeof item.kind !== 'string' || !READER_KINDS.has(item.kind)) return `kind ${String(item.kind)}`;
  if (!isOptionalText(item.group) || !isOptionalText(item.room) || !isOptionalText(item.lecturer)) {
    return 'group, room or lecturer is not text';
  }
  if (item.week !== null && item.week !== 'A' && item.week !== 'B') return `week ${String(item.week)}`;
  return null;
}

function isWarning(item: unknown): item is ReaderWarning {
  return (
    isObject(item) &&
    typeof item.file === 'string' &&
    Number.isInteger(item.page) &&
    typeof item.problem === 'string' &&
    typeof item.text === 'string'
  );
}

export function checkReaderOutput(value: unknown): ReaderOutputCheck {
  if (
    !isObject(value) ||
    value.error !== null ||
    (value.layout !== 'grid' && value.layout !== 'cards') ||
    !Array.isArray(value.classes) ||
    !Array.isArray(value.warnings) ||
    !value.warnings.every(isWarning)
  ) {
    return { ok: false, reason: 'shape', detail: 'reader output does not match the success document' };
  }
  for (const [index, item] of value.classes.entries()) {
    const problem = classProblem(item);
    if (problem) return { ok: false, reason: 'class', detail: `class ${index}: ${problem}` };
  }
  return { ok: true, output: value as unknown as ReaderSuccess };
}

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
      formatPdfIssue(
        shownName(warning.file),
        warning.page,
        WARNING_LABEL[warning.problem as ReaderWarningProblem] ?? warning.problem,
        warning.text,
      ),
    );
  }

  const errors = entries.length === 0 ? [NO_CLASSES_READ] : [];
  return { format: 'pdf', entries, errors, warnings, groups: [...groups.values()] };
}
