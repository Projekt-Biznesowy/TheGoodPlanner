import * as XLSX from 'xlsx';

export type DeliveryMode = 'IN_PERSON' | 'ONLINE';
export type Recurrence = 'WEEKLY' | 'WEEK_A' | 'WEEK_B' | 'SELECTED_DATES';
export type ClassType =
  | 'LECTURE'
  | 'EXERCISE'
  | 'LAB'
  | 'PROJECT'
  | 'SEMINAR'
  | 'LANGUAGE'
  | 'PE'
  | 'LECTURE_LAB'
  | 'LECTURE_EXERCISE';
export type GroupKind = 'DEAN' | 'EXERCISE' | 'LAB' | 'LANGUAGE' | 'ELECTIVE' | 'OTHER';

export interface ParsedClassEntry {
  row: number;
  weekday: number;
  subjectName: string;
  subjectCode: string;
  lecturerDisplayName: string;
  lecturerFirstName: string;
  lecturerLastName: string;
  classType: ClassType;
  classTypeRaw: string;
  groupCode: string;
  parentGroupCode: string | null;
  groupKind: GroupKind;
  roomCode: string | null;
  deliveryMode: DeliveryMode;
  startTime: string;
  endTime: string;
  recurrence: Recurrence;
  recurrenceNote: string | null;
}

export interface ImportRowError {
  row: number;
  problem: string;
  column: string;
}

export interface ParsePlanResult {
  format: 'inf' | 'mat';
  entries: ParsedClassEntry[];
  errors: string[];
  warnings: string[];
  groups: Array<{
    code: string;
    kind: GroupKind;
    parentCode: string | null;
  }>;
}

export class InvalidXlsxError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidXlsxError';
  }
}

const DAYS_PL = [
  'PONIEDZIAŁEK',
  'WTOREK',
  'ŚRODA',
  'CZWARTEK',
  'PIĄTEK',
  'SOBOTA',
  'NIEDZIELA',
] as const;

const DAY_NUMBER: Record<string, number> = {
  PONIEDZIAŁEK: 1,
  WTOREK: 2,
  ŚRODA: 3,
  CZWARTEK: 4,
  PIĄTEK: 5,
  SOBOTA: 6,
  NIEDZIELA: 7,
};

const LEGEND_PATTERN =
  /hala Czyżyny|Hala Kamienna|kobiety\/mężczyźni|budynek GIL|budynek WIEiK|budynek Houston|budynek WITCh|Działownia|Studium Języków Obcych|Podział godzin może ulec|INFORMACJE ORGANIZACYNE|PARKING|termin do ustalenia/i;

const TIME_AXIS_PATTERN = /^\d{1,2}[:.]\d{2}(?:\s*[-–]\s*\d{1,2}[:.]\d{2})?$/;
const HEADER_AXIS_PATTERN = /^(dzień|godzina|godziny)$/i;

const RODZAJ_MAP: [RegExp, string][] = [
  [/\bW\/C\b/i, 'W/C'],
  [/\bW\+L\b/i, 'W+L'],
  [/\bW\b/i, 'W'],
  [/\bL\b/i, 'L'],
  [/\bC\b/i, 'C'],
  [/\bP\b/i, 'P'],
  [/\bS\b/i, 'S'],
  [/wykład|wyk\b/i, 'W'],
  [/laborator|lab\b/i, 'lab'],
  [/ćwicz|ćw\b/i, 'ćw'],
  [/projekt|proj\b/i, 'proj'],
  [/seminarium|sem\b/i, 'sem'],
  [/lektorat|lek\b/i, 'lek'],
  [/wf|wychowanie/i, 'WF'],
];

interface RawParsedCell {
  przedmiot: string;
  prowadzacy: string;
  rodzaj: string;
  grupa: string | null;
  sala: string | null;
  sposob: 'stacjonarnie' | 'online';
  godzina: { od: string | null; do: string | null };
  tydzien: string | null;
  uwagi: string | null;
}

function cleanText(t: string): string {
  return t ? t.replace(/\s+/g, ' ').trim() : '';
}

function normalizeTime(t: string): string {
  return t.replace('.', ':').padStart(5, '0');
}

function parseMinutes(hhmm: string | null): number | null {
  if (!hhmm) return null;
  const m = hhmm.match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return null;
  const hours = Number(m[1]);
  const mins = Number(m[2]);
  if (hours < 0 || hours > 23 || mins < 0 || mins > 59) return null;
  return hours * 60 + mins;
}

function formatRowError(err: ImportRowError): string {
  return `w. ${err.row} · ${err.problem} · ${err.column}`;
}

function detectRodzaj(titleWithType: string): { przedmiot: string; rodzaj: string } {
  if (/^WF\b/i.test(titleWithType)) {
    return { przedmiot: 'WF', rodzaj: 'WF' };
  }
  const dashMatch = titleWithType.match(/^(.+?)\s*[—–-]+\s*([A-Za-z0-9/+\s.]+)\s*$/);
  if (dashMatch) {
    const rawKind = dashMatch[2].trim();
    const przedmiot = dashMatch[1].trim();
    for (const [re, kind] of RODZAJ_MAP) {
      if (re.test(rawKind)) return { przedmiot, rodzaj: kind };
    }
    return { przedmiot, rodzaj: rawKind.toUpperCase() };
  }
  return { przedmiot: titleWithType.trim(), rodzaj: '?' };
}

export function parseInfCell(raw: string, groupHeader: string | null = null): RawParsedCell | null {
  if (LEGEND_PATTERN.test(raw)) return null;

  const lines = raw
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return null;

  const { przedmiot, rodzaj } = detectRodzaj(lines[0]);
  const prowadzacy = lines[1] ?? '';
  const inlineGrupa = lines[2] ?? null;
  const grupa = inlineGrupa || groupHeader || null;

  const timeLine = lines[3] ?? '';
  const timeMatch = timeLine.match(/(\d{1,2}:\d{2})[–-](\d{1,2}:\d{2})\s*[·•]?\s*(.*)/);
  if (!timeMatch) return null;

  const od = normalizeTime(timeMatch[1]);
  const doCzas = normalizeTime(timeMatch[2]);
  const salaRaw = timeMatch[3].trim();
  const isOnline = salaRaw === 'ONLINE';
  const sala = isOnline ? null : salaRaw.replace(/^s\.\s*/, '') || null;
  const sposob = isOnline ? 'online' : 'stacjonarnie';
  const tydzien = lines[4] ?? 'co tydz.';

  return {
    przedmiot,
    prowadzacy,
    rodzaj,
    grupa,
    sala,
    sposob,
    godzina: { od, do: doCzas },
    tydzien,
    uwagi: null,
  };
}

export function parseMatCell(raw: string, groupHeader: string | null = null): RawParsedCell | null {
  let str = raw.trim();
  if (LEGEND_PATTERN.test(str)) return null;

  const timeMatch = str.match(/\b(\d{1,2}[:.]\d{2})\s*[-–]\s*(\d{1,2}[:.]\d{2})\b/);
  if (!timeMatch) return null;

  const od = normalizeTime(timeMatch[1]);
  const doCzas = normalizeTime(timeMatch[2]);
  str = str.replace(timeMatch[0], ' ');

  let uwagi: string | null = null;
  let tydzien = 'co tydz.';
  const remarkMatches = str.match(/\([^)]+\)/g);
  if (remarkMatches) {
    const combinedRemarks = remarkMatches.map((r) => r.slice(1, -1).trim()).join('; ');
    uwagi = combinedRemarks;
    if (!/osoby\s+zapisane|przerw/i.test(combinedRemarks)) {
      tydzien = combinedRemarks;
    }
    for (const r of remarkMatches) {
      str = str.replace(r, ' ');
    }
  }

  let sposob: 'online' | 'stacjonarnie' = 'stacjonarnie';
  let sala: string | null = null;
  if (/\b(ZDALNIE|ONLINE)\b/i.test(str)) {
    sposob = 'online';
    str = str.replace(/\b(ZDALNIE|ONLINE)\b/gi, ' ');
  }

  let grupa: string | null = null;
  const grMatch = str.match(
    /\b(?:gr\.\s*([A-Za-z0-9_]+)|gr\s+([0-9]+[A-Za-z0-9_]*|L[0-9]+)|grupa\s+([A-Za-z0-9_]+))\b/i,
  );
  if (grMatch) {
    grupa = (grMatch[1] || grMatch[2] || grMatch[3]).trim();
    str = str.replace(grMatch[0], ' ');
  } else if (groupHeader) {
    grupa = groupHeader.trim();
  }

  if (sposob !== 'online') {
    const salaMatch =
      str.match(
        /\b(?:s\.\s*|sala\s+)([0-9A-Z][0-9A-Za-z/]*(?:\s+SJO|\s+WITCh|\s+GIL|\s+Houston)?)\b/,
      ) || str.match(/\b(H\/K|H\/C)\b/i);
    if (salaMatch) {
      if (/^H\//i.test(salaMatch[1] || salaMatch[0])) {
        sala = salaMatch[0].toUpperCase() === 'H/K' ? 'Hala Kamienna' : 'Hala Czyżyny';
      } else {
        sala = 's. ' + (salaMatch[1] || salaMatch[0]).trim();
      }
      str = str.replace(salaMatch[0], ' ');
    }
  }

  let prowadzacy = '';
  const teacherWithTitleRe =
    /\b(?:[Pp]rof\.\s*(?:[Dd]r\s*hab\.\s*)?|[Dd]r\s*hab\.\s*(?:[Pp]rof\.?\s*PK)?|(?:[Dd]r|[Mm]gr)\s*inż\.+\s*|[Dd]r\s+|[Mm]gr\s+)[A-ZĄĆĘŁŃÓŚŹŻ][a-zà-ÿąćęłńóśźż.]*(?:\s*-\s*[A-ZĄĆĘŁŃÓŚŹŻ][a-zà-ÿąćęłńóśźż.]*)?(?:\s*[A-ZĄĆĘŁŃÓŚŹŻ][a-zà-ÿąćęłńóśźż.]*(?:\s*-\s*[A-ZĄĆĘŁŃÓŚŹŻ][a-zà-ÿąćęłńóśźż.]*)?)*(?:,\s*[Pp]rof\.?\s*PK)?/;
  const tMatch1 = str.match(teacherWithTitleRe);
  if (tMatch1) {
    prowadzacy = cleanText(tMatch1[0]);
    str = str.replace(tMatch1[0], ' ');
  } else {
    const tMatch2 = str.match(/\b[A-ZĄĆĘŁŃÓŚŹŻ]\.\s*[A-ZĄĆĘŁŃÓŚŹŻ][a-zà-ÿąćęłńóśźż.]+\b/);
    if (tMatch2) {
      prowadzacy = cleanText(tMatch2[0]);
      str = str.replace(tMatch2[0], ' ');
    }
  }

  str = cleanText(str);
  let przedmiot = str;
  let rodzaj = '?';

  const kindMatch = str.match(
    /[-–]\s*(ćw\.?|lab\.?|wykład|wyk\.?|s\.|sem\.?|proj\.?|projekt|lektorat|lek\.?|W|L|C|P|S|W\+L|W\/C)\s*$/i,
  );
  if (kindMatch) {
    const rawK = kindMatch[1].toLowerCase().replace(/\.$/, '');
    if (rawK === 'wykład' || rawK === 'wyk' || rawK === 'w') rodzaj = 'W';
    else if (rawK === 'ćw' || rawK === 'c') rodzaj = 'ćw';
    else if (rawK === 'lab' || rawK === 'l') rodzaj = 'lab';
    else if (rawK === 'proj' || rawK === 'projekt' || rawK === 'p') rodzaj = 'proj';
    else if (rawK === 's' || rawK === 'sem') rodzaj = 'sem';
    else if (rawK === 'w+l') rodzaj = 'W+L';
    else if (rawK === 'w/c') rodzaj = 'W/C';
    else if (rawK === 'lek' || rawK === 'lektorat') rodzaj = 'lek';
    else rodzaj = rawK;

    przedmiot = str.slice(0, kindMatch.index).trim();
  } else if (/^Sem(?:\.|inarium)\s*dyplomowe/i.test(str)) {
    rodzaj = 'sem';
    przedmiot = 'Seminarium dyplomowe';
  } else if (/^Seminarium/i.test(str)) {
    rodzaj = 'sem';
    przedmiot = 'Seminarium';
  } else if (/angielski|english|niemiecki/i.test(str)) {
    rodzaj = 'lek';
  } else if (/^WF\b/i.test(str)) {
    rodzaj = 'WF';
    przedmiot = 'WF';
  }

  przedmiot = cleanText(przedmiot.replace(/[-–,\s]+$/, ''));
  if (przedmiot.length > 0) {
    przedmiot = przedmiot.charAt(0).toUpperCase() + przedmiot.slice(1);
  }

  return {
    przedmiot,
    prowadzacy,
    rodzaj,
    grupa,
    sala,
    sposob,
    godzina: { od, do: doCzas },
    tydzien,
    uwagi,
  };
}

function detectFormat(rows: unknown[][]): 'inf' | 'mat' | 'unknown' {
  for (const row of rows) {
    if (!row) continue;
    for (const cell of row) {
      if (typeof cell !== 'string' || cell.length < 10) continue;
      if (cell.includes('\n') && /[—–]/.test(cell)) return 'inf';
      if (/\s{5,}/.test(cell) && /\d{1,2}[:.]\d{2}/.test(cell)) return 'mat';
    }
  }
  return 'unknown';
}

function findDayBoundaries(rows: unknown[][]): Array<{ day: string; startRow: number }> {
  const boundaries: Array<{ day: string; startRow: number }> = [];
  rows.forEach((row, r) => {
    if (!row) return;
    const cell0 = String(row[0] ?? '').trim();
    if (!(DAYS_PL as readonly string[]).includes(cell0)) return;
    const prev = boundaries[boundaries.length - 1];
    if (prev && prev.startRow >= r - 2 && prev.day === cell0) return;
    boundaries.push({ day: cell0, startRow: r });
  });
  return boundaries;
}

function diagnoseUnparsedCell(
  rawPart: string,
  format: 'inf' | 'mat',
  excelRow: number,
  colGroup: string | null,
): ImportRowError {
  const lines = rawPart
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  if (format !== 'mat' && lines.length >= 3 && /\d{1,2}:\d{2}[–-]\d{1,2}:\d{2}/.test(lines[2])) {
    return {
      row: excelRow,
      problem: 'Brak grupy lub przesunięty układ komórki',
      column: 'Wiersz z grupą w komórce jest pusty lub przesunięty',
    };
  }

  if (!/\d{1,2}[:.]\d{2}\s*[-–]\s*\d{1,2}[:.]\d{2}/.test(rawPart)) {
    return {
      row: excelRow,
      problem: 'Niepoprawne godziny zajęć',
      column: 'Kolumna „Godziny” ma błędny zakres lub brak czasu',
    };
  }

  return {
    row: excelRow,
    problem: 'Nieczytelny wpis zajęć',
    column: colGroup ? `Komórka grupy ${colGroup}` : 'Struktura komórki nie pasuje do szablonu PK',
  };
}

function validateParsedEntry(entry: RawParsedCell, row: number): ImportRowError[] {
  const errors: ImportRowError[] = [];

  if (!entry.przedmiot.trim()) {
    errors.push({
      row,
      problem: 'Brak nazwy przedmiotu',
      column: 'Kolumna „Przedmiot” jest pusta',
    });
  }

  const startMins = parseMinutes(entry.godzina.od);
  const endMins = parseMinutes(entry.godzina.do);
  if (startMins === null || endMins === null || endMins <= startMins) {
    errors.push({
      row,
      problem: 'Niepoprawne godziny zajęć',
      column: 'Kolumna „Godziny” ma błędny zakres',
    });
  }

  if (entry.sposob === 'stacjonarnie' && (!entry.sala || !entry.sala.trim())) {
    errors.push({
      row,
      problem: 'Brak sali',
      column: 'Kolumna „Sala” jest pusta',
    });
  }

  if (!entry.prowadzacy.trim()) {
    errors.push({
      row,
      problem: 'Brak prowadzącego',
      column: 'Kolumna „Prowadzący” jest pusta',
    });
  }

  if (!entry.grupa || !entry.grupa.trim()) {
    errors.push({
      row,
      problem: 'Brak grupy',
      column: 'Kolumna „Grupa” jest pusta',
    });
  }

  return errors;
}

function mapClassType(rodzaj: string): ClassType {
  const r = rodzaj.trim().toLowerCase();
  if (r === 'w' || r === 'wykład') return 'LECTURE';
  if (r === 'ćw' || r === 'c') return 'EXERCISE';
  if (r === 'lab' || r === 'l') return 'LAB';
  if (r === 'proj' || r === 'p' || r === 'projekt') return 'PROJECT';
  if (r === 'sem' || r === 's' || r === 'seminarium') return 'SEMINAR';
  if (r === 'lek' || r === 'lektorat') return 'LANGUAGE';
  if (r === 'wf') return 'PE';
  if (r === 'w+l') return 'LECTURE_LAB';
  if (r === 'w/c') return 'LECTURE_EXERCISE';
  return 'LECTURE';
}

function mapRecurrence(tydzien: string | null, uwagi: string | null): { recurrence: Recurrence; note: string | null } {
  const raw = (tydzien ?? '').trim();
  if (!raw || /^co tydz\.?$/i.test(raw)) {
    return { recurrence: 'WEEKLY', note: uwagi ?? null };
  }
  if (/tydzie[nń]\s*a|\btyg\.\s*a\b|^a$/i.test(raw)) {
    return { recurrence: 'WEEK_A', note: raw };
  }
  if (/tydzie[nń]\s*b|\btyg\.\s*b\b|^b$/i.test(raw)) {
    return { recurrence: 'WEEK_B', note: raw };
  }
  return { recurrence: 'SELECTED_DATES', note: raw };
}

function inferGroupKind(code: string, classType: ClassType): GroupKind {
  const trimmed = code.trim();
  if (/^GL\d+/i.test(trimmed) || /^grupa\s+/i.test(trimmed)) return 'DEAN';
  if (/^L\d+/i.test(trimmed)) return 'LAB';
  if (/^[CĆ]\d+/i.test(trimmed)) return 'EXERCISE';
  if (classType === 'LANGUAGE' || /\bSJO\b/i.test(trimmed)) return 'LANGUAGE';
  if (classType === 'LAB') return 'LAB';
  if (classType === 'EXERCISE') return 'EXERCISE';
  if (classType === 'LECTURE') return 'DEAN';
  return 'OTHER';
}

function generateSubjectCode(name: string): string {
  const words = name
    .replace(/[^A-Za-zÀ-ÖØ-öø-ÿĄĆĘŁŃÓŚŹŻąćęłńóśźż0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 0);
  if (words.length === 0) return 'SUBJ';
  if (words.length === 1) return words[0].slice(0, 4).toUpperCase();
  const initials = words
    .filter((w) => !['i', 'w', 'z', 'na', 'do', 'od', 'dla', 'oraz'].includes(w.toLowerCase()))
    .map((w) => w[0].toUpperCase())
    .join('');
  return (initials || words[0].slice(0, 3).toUpperCase()).slice(0, 12);
}

function splitLecturerName(displayName: string): { firstName: string; lastName: string } {
  const stripped = displayName
    .replace(/\b(?:prof\.|dr|hab\.|inż\.|mgr|lic\.|PK)\b/gi, ' ')
    .replace(/[,]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const tokens = stripped.split(' ').filter(Boolean);
  if (tokens.length >= 2) {
    return {
      firstName: tokens[0],
      lastName: tokens.slice(1).join(' '),
    };
  }
  if (tokens.length === 1) {
    return { firstName: '', lastName: tokens[0] };
  }
  return { firstName: '', lastName: displayName.trim() };
}

export function parsePlanXlsx(buffer: Buffer): ParsePlanResult {
  if (!buffer || buffer.length === 0) {
    throw new InvalidXlsxError('Empty file');
  }

  let wb: XLSX.WorkBook;
  try {
    wb = XLSX.read(buffer, { type: 'buffer' });
  } catch {
    throw new InvalidXlsxError('Unable to read XLSX workbook');
  }

  const sheetName = wb.SheetNames[0];
  if (!sheetName) {
    throw new InvalidXlsxError('Workbook has no sheets');
  }

  const sheet = wb.Sheets[sheetName];
  const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1 });
  const format = detectFormat(rows);
  const dayBoundaries = findDayBoundaries(rows);

  if (format === 'unknown' || dayBoundaries.length === 0) {
    throw new InvalidXlsxError('Workbook does not match PK INF or MAT timetable structure');
  }

  const firstDayRow = dayBoundaries[0].startRow;
  const groupHeaderRow = Math.max(0, firstDayRow - 1);
  const rawHeaders = (rows[groupHeaderRow] ?? []).map((cell) => cleanText(String(cell ?? '')));

  const groupHeaders: string[] = [];
  let lastGroup = '';
  for (let c = 0; c < rawHeaders.length; c += 1) {
    if (rawHeaders[c]) lastGroup = rawHeaders[c];
    groupHeaders[c] = lastGroup;
  }

  const errors: string[] = [];
  const warnings: string[] = [];
  const entries: ParsedClassEntry[] = [];
  const groupMap = new Map<string, { code: string; kind: GroupKind; parentCode: string | null }>();

  for (let i = 0; i < dayBoundaries.length; i += 1) {
    const { day, startRow } = dayBoundaries[i];
    const weekday = DAY_NUMBER[day];
    if (!weekday) continue;

    const nextDayRow = dayBoundaries[i + 1]?.startRow;
    const maxDaySpan = format === 'mat' ? 60 : 70;
    const endRow = nextDayRow ?? Math.min(rows.length, startRow + maxDaySpan);

    for (let r = startRow; r < endRow; r += 1) {
      const row = rows[r];
      if (!row) continue;

      const c0 = String(row[0] ?? '').trim();
      if (LEGEND_PATTERN.test(c0)) break;

      const excelRow = r + 1;

      for (let c = 2; c < row.length; c += 1) {
        const cell = row[c];
        if (typeof cell !== 'string') continue;
        const trimmedCell = cell.trim();
        if (!trimmedCell) continue;
        if (
          (DAYS_PL as readonly string[]).includes(trimmedCell) ||
          TIME_AXIS_PATTERN.test(trimmedCell) ||
          HEADER_AXIS_PATTERN.test(trimmedCell) ||
          LEGEND_PATTERN.test(trimmedCell)
        ) {
          continue;
        }

        const parts = format === 'inf' ? trimmedCell.split('\n\n') : [trimmedCell];
        const colGroup = groupHeaders[c] || null;

        for (const rawPart of parts) {
          const part = rawPart.trim();
          if (!part || LEGEND_PATTERN.test(part)) continue;

          const parsed =
            format === 'mat' ? parseMatCell(part, colGroup) : parseInfCell(part, colGroup);
          if (!parsed) {
            errors.push(formatRowError(diagnoseUnparsedCell(part, format, excelRow, colGroup)));
            continue;
          }

          const entryErrors = validateParsedEntry(parsed, excelRow);
          if (entryErrors.length > 0) {
            for (const err of entryErrors) {
              errors.push(formatRowError(err));
            }
            continue;
          }

          const classType = mapClassType(parsed.rodzaj);
          const groupCode = parsed.grupa!.trim();
          const groupKind = inferGroupKind(groupCode, classType);
          const parentGroupCode =
            colGroup &&
            colGroup !== groupCode &&
            (groupKind === 'LAB' || groupKind === 'EXERCISE') &&
            /^GL\d+/i.test(colGroup)
              ? colGroup
              : null;

          if (parentGroupCode && !groupMap.has(parentGroupCode)) {
            groupMap.set(parentGroupCode, {
              code: parentGroupCode,
              kind: 'DEAN',
              parentCode: null,
            });
          }

          const existingGroup = groupMap.get(groupCode);
          if (!existingGroup) {
            groupMap.set(groupCode, {
              code: groupCode,
              kind: groupKind,
              parentCode: parentGroupCode,
            });
          } else if (!existingGroup.parentCode && parentGroupCode) {
            existingGroup.parentCode = parentGroupCode;
          }

          const { recurrence, note } = mapRecurrence(parsed.tydzien, parsed.uwagi);
          const lecturerDisplayName = cleanText(parsed.prowadzacy);
          const { firstName, lastName } = splitLecturerName(lecturerDisplayName);

          entries.push({
            row: excelRow,
            weekday,
            subjectName: cleanText(parsed.przedmiot),
            subjectCode: generateSubjectCode(parsed.przedmiot),
            lecturerDisplayName,
            lecturerFirstName: firstName,
            lecturerLastName: lastName,
            classType,
            classTypeRaw: parsed.rodzaj,
            groupCode,
            parentGroupCode,
            groupKind,
            roomCode: parsed.sposob === 'online' ? null : (parsed.sala?.trim() || null),
            deliveryMode: parsed.sposob === 'online' ? 'ONLINE' : 'IN_PERSON',
            startTime: parsed.godzina.od!,
            endTime: parsed.godzina.do!,
            recurrence,
            recurrenceNote: note,
          });
        }
      }
    }
  }

  return {
    format,
    entries,
    errors,
    warnings,
    groups: [...groupMap.values()],
  };
}
