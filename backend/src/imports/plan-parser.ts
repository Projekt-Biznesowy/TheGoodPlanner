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

export interface CohortTarget {
  fieldName: string;
  degree: 'FIRST' | 'SECOND';
  semester: number;
  specialization: string | null;
}

export interface ParsePlanOptions {
  cohort?: CohortTarget;
  fileName?: string;
}

export interface ParsedClassEntry {
  row: number;
  weekday: number;
  subjectName: string;
  subjectCode: string;
  lecturerDisplayName: string | null;
  lecturerFirstName: string | null;
  lecturerLastName: string | null;
  classType: ClassType;
  classTypeRaw: string;
  groupCode: string | null;
  parentGroupCode: string | null;
  groupKind: GroupKind | null;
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
  format: 'inf' | 'mat' | 'pdf';
  entries: ParsedClassEntry[];
  errors: string[];
  warnings: string[];
  groups: Array<{
    code: string;
    kind: GroupKind;
    parentCode?: string | null;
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
const WHOLE_COHORT_PATTERN = /cały\s+rocznik|wskazani\s+uczestnicy/i;

const CLASS_KIND_MAP: [RegExp, string][] = [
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
  subject: string;
  lecturer: string;
  kindRaw: string;
  group: string | null;
  room: string | null;
  deliveryMode: 'in_person' | 'online';
  time: { start: string | null; end: string | null };
  weekNote: string | null;
  remarks: string | null;
}

interface OfferBand {
  id: string;
  label: string;
  degree: 1 | 2 | null;
  semester: number | null;
  fieldName: string | null;
  specialization: string | null;
  startCol: number;
  endCol: number;
}

export function hasValidSpreadsheetSignature(buffer: Buffer): boolean {
  if (!buffer || buffer.length < 4) return false;

  const isZip =
    buffer[0] === 0x50 &&
    buffer[1] === 0x4b &&
    (buffer[2] === 0x03 || buffer[2] === 0x05 || buffer[2] === 0x07) &&
    (buffer[3] === 0x04 || buffer[3] === 0x06 || buffer[3] === 0x08);
  if (isZip) return true;

  return (
    buffer.length >= 8 &&
    buffer[0] === 0xd0 &&
    buffer[1] === 0xcf &&
    buffer[2] === 0x11 &&
    buffer[3] === 0xe0 &&
    buffer[4] === 0xa1 &&
    buffer[5] === 0xb1 &&
    buffer[6] === 0x1a &&
    buffer[7] === 0xe1
  );
}

function cleanText(text: string): string {
  return text ? text.replace(/\s+/g, ' ').trim() : '';
}

function normalizeText(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ');
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function normalizeTime(value: string): string {
  return value.replace('.', ':').padStart(5, '0');
}

function parseMinutes(hhmm: string | null): number | null {
  if (!hhmm) return null;
  const match = hhmm.match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return null;
  const hours = Number(match[1]);
  const mins = Number(match[2]);
  if (hours < 0 || hours > 23 || mins < 0 || mins > 59) return null;
  return hours * 60 + mins;
}

function formatRowError(err: ImportRowError): string {
  return `w. ${err.row} · ${err.problem} · ${err.column}`;
}

function detectClassKind(titleWithType: string): { subject: string; kindRaw: string } {
  if (/^WF\b/i.test(titleWithType)) {
    return { subject: 'WF', kindRaw: 'WF' };
  }
  const dashMatch = titleWithType.match(/^(.+?)\s*[—–-]+\s*([A-Za-z0-9/+\s.]+)\s*$/);
  if (dashMatch) {
    const rawKind = dashMatch[2].trim();
    const subject = dashMatch[1].trim();
    for (const [pattern, kind] of CLASS_KIND_MAP) {
      if (pattern.test(rawKind)) return { subject, kindRaw: kind };
    }
    return { subject, kindRaw: rawKind.toUpperCase() };
  }
  return { subject: titleWithType.trim(), kindRaw: '?' };
}

export function parseInfCell(raw: string, groupHeader: string | null = null): RawParsedCell | null {
  if (LEGEND_PATTERN.test(raw)) return null;

  const lines = raw
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
  if (lines.length < 2) return null;

  const { subject, kindRaw } = detectClassKind(lines[0]);
  const lecturer = lines[1] ?? '';
  const inlineGroup = lines[2] ?? null;
  const group = inlineGroup || groupHeader || null;

  const timeLine = lines[3] ?? '';
  const timeMatch = timeLine.match(/(\d{1,2}[:.]\d{2})\s*[–-]\s*(\d{1,2}[:.]\d{2})\s*[·•]?\s*(.*)/);
  if (!timeMatch) return null;

  const startTime = normalizeTime(timeMatch[1]);
  const endTime = normalizeTime(timeMatch[2]);
  const roomRaw = timeMatch[3].trim();
  const isOnline = /\b(?:ONLINE|ZDALNIE)\b/i.test(roomRaw);
  const room = isOnline ? null : roomRaw.replace(/^(?:s\.|sala)\s*/i, '').trim() || null;
  const deliveryMode: 'in_person' | 'online' = isOnline ? 'online' : 'in_person';
  const weekNote = lines[4] ?? 'co tydz.';

  return {
    subject,
    lecturer,
    kindRaw,
    group,
    room,
    deliveryMode,
    time: { start: startTime, end: endTime },
    weekNote,
    remarks: null,
  };
}

export function parseMatCell(raw: string, groupHeader: string | null = null): RawParsedCell | null {
  let text = raw.trim();
  if (LEGEND_PATTERN.test(text)) return null;

  const timeMatch = text.match(/\b(\d{1,2}[:.]\d{2})\s*[-–]\s*(\d{1,2}[:.]\d{2})\b/);
  if (!timeMatch) return null;

  const startTime = normalizeTime(timeMatch[1]);
  const endTime = normalizeTime(timeMatch[2]);
  text = text.replace(timeMatch[0], ' ');

  let remarks: string | null = null;
  let weekNote = 'co tydz.';
  const remarkMatches = text.match(/\([^)]+\)/g);
  if (remarkMatches) {
    const combinedRemarks = remarkMatches.map((r) => r.slice(1, -1).trim()).join('; ');
    remarks = combinedRemarks;
    if (!/osoby\s+zapisane|przerw/i.test(combinedRemarks)) {
      weekNote = combinedRemarks;
    }
    for (const remark of remarkMatches) {
      text = text.replace(remark, ' ');
    }
  }

  let deliveryMode: 'in_person' | 'online' = 'in_person';
  let room: string | null = null;
  if (/\b(ZDALNIE|ONLINE)\b/i.test(text)) {
    deliveryMode = 'online';
    text = text.replace(/\b(ZDALNIE|ONLINE)\b/gi, ' ');
  }

  let group: string | null = null;
  const groupMatch = text.match(
    /\b(?:gr\.\s*([A-Za-z0-9_]+)|gr\s+([0-9]+[A-Za-z0-9_]*|L[0-9]+)|grupa\s+([A-Za-z0-9_]+))\b/i,
  );
  if (groupMatch) {
    group = (groupMatch[1] || groupMatch[2] || groupMatch[3]).trim();
    text = text.replace(groupMatch[0], ' ');
  } else if (groupHeader) {
    group = groupHeader.trim();
  }

  if (deliveryMode !== 'online') {
    const roomMatch =
      text.match(
        /\b(?:s\.\s*|sala\s+)([0-9A-Z][0-9A-Za-z/]*(?:\s+SJO|\s+WITCh|\s+GIL|\s+Houston)?)\b/,
      ) || text.match(/\b(H\/K|H\/C)\b/i);
    if (roomMatch) {
      if (/^H\//i.test(roomMatch[1] || roomMatch[0])) {
        room = roomMatch[0].toUpperCase() === 'H/K' ? 'Hala Kamienna' : 'Hala Czyżyny';
      } else {
        room = (roomMatch[1] || roomMatch[0]).trim();
      }
      text = text.replace(roomMatch[0], ' ');
    }
  }

  let lecturer = '';
  const teacherWithTitleRe =
    /\b(?:[Pp]rof\.\s*(?:[Dd]r\s*hab\.\s*)?|[Dd]r\s*hab\.\s*(?:[Pp]rof\.?\s*PK)?|(?:[Dd]r|[Mm]gr)\s*inż\.+\s*|[Dd]r\s+|[Mm]gr\s+)[A-ZĄĆĘŁŃÓŚŹŻ][a-zà-ÿąćęłńóśźż.]*(?:\s*-\s*[A-ZĄĆĘŁŃÓŚŹŻ][a-zà-ÿąćęłńóśźż.]*)?(?:\s*[A-ZĄĆĘŁŃÓŚŹŻ][a-zà-ÿąćęłńóśźż.]*(?:\s*-\s*[A-ZĄĆĘŁŃÓŚŹŻ][a-zà-ÿąćęłńóśźż.]*)?)*(?:,\s*[Pp]rof\.?\s*PK)?/;
  const titleMatch = text.match(teacherWithTitleRe);
  if (titleMatch) {
    lecturer = cleanText(titleMatch[0]);
    text = text.replace(titleMatch[0], ' ');
  } else {
    const initialMatch = text.match(/\b[A-ZĄĆĘŁŃÓŚŹŻ]\.\s*[A-ZĄĆĘŁŃÓŚŹŻ][a-zà-ÿąćęłńóśźż.]+\b/);
    if (initialMatch) {
      lecturer = cleanText(initialMatch[0]);
      text = text.replace(initialMatch[0], ' ');
    }
  }

  text = cleanText(text);
  let subject = text;
  let kindRaw = '?';

  const kindMatch = text.match(
    /[-–]\s*(ćw\.?|lab\.?|wykład|wyk\.?|s\.|sem\.?|proj\.?|projekt|lektorat|lek\.?|W|L|C|P|S|W\+L|W\/C)\s*$/i,
  );
  if (kindMatch) {
    const normalizedKind = kindMatch[1].toLowerCase().replace(/\.$/, '');
    if (normalizedKind === 'wykład' || normalizedKind === 'wyk' || normalizedKind === 'w') kindRaw = 'W';
    else if (normalizedKind === 'ćw' || normalizedKind === 'c') kindRaw = 'ćw';
    else if (normalizedKind === 'lab' || normalizedKind === 'l') kindRaw = 'lab';
    else if (normalizedKind === 'proj' || normalizedKind === 'projekt' || normalizedKind === 'p') kindRaw = 'proj';
    else if (normalizedKind === 's' || normalizedKind === 'sem') kindRaw = 'sem';
    else if (normalizedKind === 'w+l') kindRaw = 'W+L';
    else if (normalizedKind === 'w/c') kindRaw = 'W/C';
    else if (normalizedKind === 'lek' || normalizedKind === 'lektorat') kindRaw = 'lek';
    else kindRaw = normalizedKind;

    subject = text.slice(0, kindMatch.index).trim();
  } else if (/^Sem(?:\.|inarium)\s*dyplomowe/i.test(text)) {
    kindRaw = 'sem';
    subject = 'Seminarium dyplomowe';
  } else if (/^Seminarium/i.test(text)) {
    kindRaw = 'sem';
    subject = 'Seminarium';
  } else if (/angielski|english|niemiecki/i.test(text)) {
    kindRaw = 'lek';
  } else if (/^WF\b/i.test(text)) {
    kindRaw = 'WF';
    subject = 'WF';
  }

  subject = cleanText(subject.replace(/[-–,\s]+$/, ''));
  if (subject.length > 0) {
    subject = subject.charAt(0).toUpperCase() + subject.slice(1);
  }

  return {
    subject,
    lecturer,
    kindRaw,
    group,
    room,
    deliveryMode,
    time: { start: startTime, end: endTime },
    weekNote,
    remarks,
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

function inferBaseField(rows: unknown[][], firstDayRow: number, fileName?: string): string {
  const limit = Math.max(12, firstDayRow);
  for (let r = 0; r < limit; r += 1) {
    const row = rows[r];
    if (!row) continue;
    for (const cell of row) {
      if (typeof cell !== 'string') continue;
      const text = cleanText(cell);
      if (/KIERUNEK\s+MATEMATYKA\s+STOSOWANA/i.test(text)) return 'Matematyka Stosowana';
      if (/KIERUNEK\s+MATEMATYKA/i.test(text)) return 'Matematyka';
      if (/KIERUNEK\s+INFORMATYKA/i.test(text)) return 'Informatyka';
    }
  }

  const lowerFile = (fileName ?? '').toLowerCase();
  if (lowerFile.includes('stosowana')) return 'Matematyka Stosowana';
  if (lowerFile.includes('mat')) return 'Matematyka';
  if (lowerFile.includes('inf')) return 'Informatyka';
  return 'Informatyka';
}

function findAxisColumns(rows: unknown[][], firstDayRow: number, maxCol: number): number[] {
  const axisCols: number[] = [];
  const probeRows = [firstDayRow, firstDayRow + 1].filter((r) => r < rows.length);
  for (let c = 2; c <= maxCol; c += 1) {
    const isDayAxis = probeRows.some((r) => {
      const val = String(rows[r]?.[c] ?? '').trim();
      return (DAYS_PL as readonly string[]).includes(val);
    });
    if (isDayAxis) {
      axisCols.push(c);
    }
  }
  return axisCols;
}

function clampBandEnd(startCol: number, proposedEndCol: number, axisCols: number[]): number {
  let endCol = proposedEndCol;
  for (const axisCol of axisCols) {
    if (axisCol > startCol && axisCol - 1 < endCol) {
      endCol = axisCol - 1;
    }
  }
  return endCol;
}

function extractOfferBands(
  rows: unknown[][],
  format: 'inf' | 'mat',
  baseField: string,
  firstDayRow: number,
  maxCol: number,
): OfferBand[] {
  const axisCols = findAxisColumns(rows, firstDayRow, maxCol);

  if (format === 'inf') {
    const groupHeaderRow = Math.max(0, firstDayRow - 1);
    let offerRowIdx = -1;
    for (let r = groupHeaderRow - 1; r >= 0; r -= 1) {
      const row = rows[r];
      if (!row) continue;
      if (row.some((c) => typeof c === 'string' && /(?:I{1,2}\s*st\.|ERASMUS)/i.test(c))) {
        offerRowIdx = r;
        break;
      }
    }
    if (offerRowIdx === -1) return [];

    const offerRow = rows[offerRowIdx] ?? [];
    const headers: Array<{ startCol: number; rawLabel: string }> = [];
    for (let c = 2; c < offerRow.length; c += 1) {
      const val = offerRow[c];
      if (typeof val === 'string' && val.trim()) {
        headers.push({ startCol: c, rawLabel: cleanText(val) });
      }
    }

    const bands: OfferBand[] = [];
    for (let i = 0; i < headers.length; i += 1) {
      const curr = headers[i];
      const next = headers[i + 1];
      const rawEndCol = next ? next.startCol - 1 : maxCol;
      const endCol = clampBandEnd(curr.startCol, rawEndCol, axisCols);
      const label = curr.rawLabel;

      if (/ERASMUS/i.test(label)) {
        bands.push({
          id: 'erasmus',
          label: 'ERASMUS',
          degree: null,
          semester: null,
          fieldName: 'ERASMUS',
          specialization: null,
          startCol: curr.startCol,
          endCol,
        });
        continue;
      }

      let degree: 1 | 2 | null = null;
      if (/II\s*st/i.test(label)) degree = 2;
      else if (/I\s*st/i.test(label)) degree = 1;

      const semMatch = label.match(/sem\.?\s*(\d+)/i);
      const semester = semMatch ? Number(semMatch[1]) : null;

      let fieldName = baseField;
      if (/\bCP\b/i.test(label)) {
        fieldName = 'Informatyka z Cyberpsychologią';
      }

      const specMatch = label.match(/\b(CY|DS|SIRR)\b/i);
      const specialization = specMatch ? specMatch[1].toUpperCase() : null;

      bands.push({
        id: slugify(label),
        label,
        degree,
        semester,
        fieldName,
        specialization,
        startCol: curr.startCol,
        endCol,
      });
    }

    return bands;
  }

  let degreeRowIdx = -1;
  let yearRowIdx = -1;
  let isSummer = false;
  for (let r = 0; r < firstDayRow; r += 1) {
    const row = rows[r] ?? [];
    if (row.some((c) => typeof c === 'string' && /stopie[nń]/i.test(c))) {
      degreeRowIdx = r;
    }
    if (row.some((c) => typeof c === 'string' && /ROK\s+[IV]+/i.test(c))) {
      yearRowIdx = r;
    }
    if (row.some((c) => typeof c === 'string' && /\bletni\b/i.test(c))) {
      isSummer = true;
    }
  }

  if (yearRowIdx === -1) return [];

  const degreeByCol: Array<1 | 2> = [];
  let currentDegree: 1 | 2 = 1;
  const degreeRow = degreeRowIdx >= 0 ? (rows[degreeRowIdx] ?? []) : [];
  for (let c = 2; c <= maxCol; c += 1) {
    const val = degreeRow[c];
    if (typeof val === 'string') {
      if (/II\s*stop/i.test(val) || /II\s*st/i.test(val)) currentDegree = 2;
      else if (/I\s*stop/i.test(val) || /I\s*st/i.test(val)) currentDegree = 1;
    }
    degreeByCol[c] = currentDegree;
  }

  const yearRow = rows[yearRowIdx] ?? [];
  const matHeaders: Array<{ startCol: number; rawYear: string; degree: 1 | 2 }> = [];
  for (let c = 2; c <= maxCol; c += 1) {
    const val = yearRow[c];
    if (typeof val === 'string' && /ROK\s+[IV]+/i.test(val)) {
      matHeaders.push({ startCol: c, rawYear: cleanText(val), degree: degreeByCol[c] ?? 1 });
    }
  }

  const romanToSemester: Record<string, number> = isSummer
    ? { I: 2, II: 4, III: 6, IV: 8 }
    : { I: 1, II: 3, III: 5, IV: 7 };

  return matHeaders.map((header, index) => {
    const rawEndCol = matHeaders[index + 1] ? matHeaders[index + 1].startCol - 1 : maxCol;
    const endCol = clampBandEnd(header.startCol, rawEndCol, axisCols);
    const romanMatch = header.rawYear.match(/ROK\s+([IV]+)/i);
    const roman = romanMatch ? romanMatch[1].toUpperCase() : 'I';
    const semester = romanToSemester[roman] ?? 1;
    const degreePrefix = header.degree === 2 ? 'II st.' : 'I st.';
    const label = `${degreePrefix} ${header.rawYear}`;

    return {
      id: slugify(`${degreePrefix}-${header.rawYear}`),
      label,
      degree: header.degree,
      semester,
      fieldName: baseField,
      specialization: null,
      startCol: header.startCol,
      endCol,
    };
  });
}

function matchesCohortTarget(band: OfferBand, cohort: CohortTarget): boolean {
  const targetField = normalizeText(cohort.fieldName);
  const targetSpec = cohort.specialization ? normalizeText(cohort.specialization) : null;

  if (band.id === 'erasmus') {
    return targetField === 'erasmus' || targetSpec === 'erasmus';
  }

  const targetDegree: 1 | 2 = cohort.degree === 'FIRST' ? 1 : 2;
  const bandField = band.fieldName ? normalizeText(band.fieldName) : '';
  const bandSpec = band.specialization ? normalizeText(band.specialization) : null;

  return (
    band.degree === targetDegree &&
    band.semester === cohort.semester &&
    bandSpec === targetSpec &&
    bandField === targetField
  );
}

function diagnoseUnparsedCell(
  rawPart: string,
  format: 'inf' | 'mat',
  excelRow: number,
  colGroup: string | null,
): ImportRowError {
  const lines = rawPart
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);

  if (format !== 'mat' && lines.length >= 3 && /\d{1,2}[:.]\d{2}\s*[–-]\s*\d{1,2}[:.]\d{2}/.test(lines[2])) {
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

function validateParsedEntry(
  entry: RawParsedCell,
  row: number,
  classType: ClassType,
): { errors: ImportRowError[]; warnings: ImportRowError[] } {
  const errors: ImportRowError[] = [];
  const warnings: ImportRowError[] = [];

  if (!entry.subject.trim()) {
    errors.push({
      row,
      problem: 'Brak nazwy przedmiotu',
      column: 'Kolumna „Przedmiot” jest pusta',
    });
  }

  const startMins = parseMinutes(entry.time.start);
  const endMins = parseMinutes(entry.time.end);
  if (startMins === null || endMins === null || endMins <= startMins) {
    errors.push({
      row,
      problem: 'Niepoprawne godziny zajęć',
      column: 'Kolumna „Godziny” ma błędny zakres',
    });
  }

  if (entry.deliveryMode === 'in_person' && (!entry.room || !entry.room.trim())) {
    errors.push({
      row,
      problem: 'Brak sali',
      column: 'Kolumna „Sala” jest pusta',
    });
  }

  if (!entry.group || !entry.group.trim()) {
    errors.push({
      row,
      problem: 'Brak grupy',
      column: 'Kolumna „Grupa” jest pusta',
    });
  }

  if (!entry.lecturer.trim() && classType !== 'PE') {
    warnings.push({
      row,
      problem: 'Brak prowadzącego',
      column: 'Kolumna „Prowadzący” jest pusta',
    });
  }

  if (entry.kindRaw === '?') {
    warnings.push({
      row,
      problem: 'Nieznany rodzaj zajęć, przyjęto wykład',
      column: 'Kolumna „Przedmiot”',
    });
  }

  return { errors, warnings };
}

function mapClassType(kindRaw: string): ClassType {
  const normalized = kindRaw.trim().toLowerCase();
  if (normalized === 'w' || normalized === 'wykład') return 'LECTURE';
  if (normalized === 'ćw' || normalized === 'c') return 'EXERCISE';
  if (normalized === 'lab' || normalized === 'l') return 'LAB';
  if (normalized === 'proj' || normalized === 'p' || normalized === 'projekt') return 'PROJECT';
  if (normalized === 'sem' || normalized === 's' || normalized === 'seminarium') return 'SEMINAR';
  if (normalized === 'lek' || normalized === 'lektorat') return 'LANGUAGE';
  if (normalized === 'wf') return 'PE';
  if (normalized === 'w+l') return 'LECTURE_LAB';
  if (normalized === 'w/c') return 'LECTURE_EXERCISE';
  return 'LECTURE';
}

export function mapRecurrence(
  weekRaw: string | null,
  remarks: string | null,
): { recurrence: Recurrence; note: string | null } {
  const raw = (weekRaw ?? '').trim();
  if (!raw || /^co\s+tydz\.?$/i.test(raw)) {
    return { recurrence: 'WEEKLY', note: remarks ?? null };
  }
  if (/^(?:tydzie[nń]\s*a|tyg\.?\s*a|a)(?:\s*[;,]\s*.*)?$/i.test(raw)) {
    return { recurrence: 'WEEK_A', note: raw };
  }
  if (/^(?:tydzie[nń]\s*b|tyg\.?\s*b|b)(?:\s*[;,]\s*.*)?$/i.test(raw)) {
    return { recurrence: 'WEEK_B', note: raw };
  }
  if (/^bez\b/i.test(raw) || /\bI{1,2}\s+połow/i.test(raw)) {
    return { recurrence: 'WEEKLY', note: raw };
  }
  if (/co\s+2\s+tygodni|zamienn?ie/i.test(raw)) {
    return { recurrence: 'WEEK_A', note: raw };
  }
  if (/\b\d{1,2}\.\d{1,2}(?:\.\d{4})?\b/.test(raw) || /\b\d{4}-\d{2}-\d{2}\b/.test(raw)) {
    return { recurrence: 'SELECTED_DATES', note: raw };
  }
  return { recurrence: 'SELECTED_DATES', note: raw };
}

export function inferGroupKind(code: string, classType: ClassType): GroupKind {
  const trimmed = code.trim();
  if (/językow|poziom\s+[abc][12]|\bSJO\b/i.test(trimmed)) return 'LANGUAGE';
  if (/obieraln|\bwybór\b/i.test(trimmed)) return 'ELECTIVE';
  if (/^L\d+/i.test(trimmed)) return 'LAB';
  if (/^(?:[CĆ]\d+|(?:CY|DS|SIRR)_C\d*)\b/i.test(trimmed)) return 'EXERCISE';
  if (
    /^(?:GL\d+|(?:CY|DS|SIRR)(?:_GL\d*)?)$/i.test(trimmed) ||
    /^(?:grupa\s+\d+|cały\s+rocznik|grupa\s+ochotników)/i.test(trimmed) ||
    /^(?:CY|DS|SIRR)(?:\s*\+\s*(?:CY|DS|SIRR))+$/i.test(trimmed)
  ) {
    return 'DEAN';
  }
  if (/^gr\.\s*\d+$/i.test(trimmed)) return 'OTHER';
  if (classType === 'LANGUAGE') return 'LANGUAGE';
  if (classType === 'LAB') return 'LAB';
  if (classType === 'EXERCISE') return 'EXERCISE';
  if (classType === 'LECTURE') return 'DEAN';
  return 'OTHER';
}

export function generateSubjectCode(name: string): string {
  const words = name
    .replace(/[^A-Za-zÀ-ÖØ-öø-ÿĄĆĘŁŃÓŚŹŻąćęłńóśźż0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((word) => word.length > 0);
  if (words.length === 0) return 'SUBJ';
  if (words.length === 1) return words[0].slice(0, 4).toUpperCase();
  const initials = words
    .filter((word) => !['i', 'w', 'z', 'na', 'do', 'od', 'dla', 'oraz'].includes(word.toLowerCase()))
    .map((word) => word[0].toUpperCase())
    .join('');
  return (initials || words[0].slice(0, 3).toUpperCase()).slice(0, 12);
}

export function splitLecturerName(
  displayName: string,
  format: 'inf' | 'mat' = 'mat',
): { firstName: string; lastName: string } {
  const trimmed = cleanText(displayName);
  if (!trimmed) {
    return { firstName: '', lastName: '' };
  }
  if (trimmed.includes('/') || /wspólnie/i.test(trimmed)) {
    return { firstName: '', lastName: trimmed };
  }

  const hasTitle = /(?:^|[\s,])(?:prof|dr|hab|inż|mgr|lic)(?:\.|\s|$)/i.test(trimmed);

  let stripped = trimmed.replace(/,/g, ' ');
  let prev: string;
  do {
    prev = stripped;
    stripped = stripped.replace(
      /(?:^|\s)(?:prof\.?\s*PK|prof\.|dr\.?|hab\.|inż\.|mgr\.?|lic\.|PK)(?=\s|$)/gi,
      ' ',
    );
  } while (stripped !== prev);

  stripped = stripped
    .replace(/\b([A-ZĄĆĘŁŃÓŚŹŻ]\.)(?=[A-ZĄĆĘŁŃÓŚŹŻ])/g, '$1 ')
    .replace(/\s*-\s*/g, '-')
    .replace(/\s+/g, ' ')
    .trim();

  const tokens = stripped.split(' ').filter(Boolean);
  if (tokens.length === 0) {
    return { firstName: '', lastName: trimmed };
  }
  if (tokens.length === 1) {
    return { firstName: '', lastName: tokens[0] };
  }

  if (format === 'inf' && !hasTitle && !/^[A-ZĄĆĘŁŃÓŚŹŻ]\.$/.test(tokens[0])) {
    return {
      firstName: tokens[tokens.length - 1],
      lastName: tokens.slice(0, -1).join(' '),
    };
  }

  return {
    firstName: tokens[0],
    lastName: tokens.slice(1).join(' '),
  };
}

export function parsePlanXlsx(buffer: Buffer, options?: ParsePlanOptions): ParsePlanResult {
  if (!buffer || buffer.length === 0) {
    throw new InvalidXlsxError('Empty file');
  }
  if (!hasValidSpreadsheetSignature(buffer)) {
    throw new InvalidXlsxError('File signature is not a valid XLSX or XLS workbook');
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
  const maxCol = Math.max(
    rawHeaders.length - 1,
    rows.reduce((max, row) => (Array.isArray(row) ? Math.max(max, row.length - 1) : max), 0),
  );

  const baseField = inferBaseField(rows, firstDayRow, options?.fileName);
  const detectedBands = extractOfferBands(rows, format, baseField, firstDayRow, maxCol);

  let activeBands: OfferBand[];
  if (detectedBands.length > 0 && options?.cohort) {
    activeBands = detectedBands.filter((band) => matchesCohortTarget(band, options.cohort!));
    if (activeBands.length === 0) {
      throw new InvalidXlsxError('Workbook has no timetable section matching the target cohort');
    }
  } else if (detectedBands.length > 0) {
    activeBands = detectedBands;
  } else {
    activeBands = [
      {
        id: 'default',
        label: 'default',
        degree: null,
        semester: null,
        fieldName: baseField,
        specialization: null,
        startCol: 2,
        endCol: maxCol,
      },
    ];
  }

  const groupHeadersByCol = new Map<number, string>();
  for (const band of activeBands) {
    let lastGroup = '';
    for (let c = band.startCol; c <= band.endCol; c += 1) {
      if (rawHeaders[c]) lastGroup = rawHeaders[c];
      if (lastGroup) {
        groupHeadersByCol.set(c, lastGroup);
      }
    }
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

      for (const band of activeBands) {
        const colEnd = Math.min(band.endCol, row.length - 1);
        for (let c = band.startCol; c <= colEnd; c += 1) {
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
          const colGroup = groupHeadersByCol.get(c) ?? null;

          for (const rawPart of parts) {
            const part = rawPart.trim();
            if (!part || LEGEND_PATTERN.test(part)) continue;

            const parsed =
              format === 'mat' ? parseMatCell(part, colGroup) : parseInfCell(part, colGroup);
            if (!parsed) {
              errors.push(formatRowError(diagnoseUnparsedCell(part, format, excelRow, colGroup)));
              continue;
            }

            const classType = mapClassType(parsed.kindRaw);
            const validation = validateParsedEntry(parsed, excelRow, classType);
            if (validation.errors.length > 0) {
              for (const err of validation.errors) {
                errors.push(formatRowError(err));
              }
              continue;
            }
            for (const warn of validation.warnings) {
              warnings.push(formatRowError(warn));
            }

            const rawGroupCode = parsed.group!.trim();
            const isWholeCohort = WHOLE_COHORT_PATTERN.test(rawGroupCode);
            const groupCode = isWholeCohort ? null : rawGroupCode;
            const groupKind = groupCode ? inferGroupKind(groupCode, classType) : null;
            const parentGroupCode =
              groupCode &&
              (groupKind === 'LAB' || groupKind === 'EXERCISE') &&
              colGroup &&
              colGroup !== groupCode &&
              /^(?:GL\d+|(?:CY|DS|SIRR)_GL\d*)$/i.test(colGroup) &&
              !/\+|wszystkie|cały\s+rocznik/i.test(groupCode)
                ? colGroup
                : null;

            if (parentGroupCode && !groupMap.has(parentGroupCode)) {
              groupMap.set(parentGroupCode, {
                code: parentGroupCode,
                kind: 'DEAN',
                parentCode: null,
              });
            }

            if (groupCode && groupKind) {
              const existingGroup = groupMap.get(groupCode);
              if (!existingGroup) {
                groupMap.set(groupCode, {
                  code: groupCode,
                  kind: groupKind,
                  parentCode: parentGroupCode,
                });
              } else if (
                (existingGroup.kind === 'LAB' || existingGroup.kind === 'EXERCISE') &&
                !existingGroup.parentCode &&
                parentGroupCode
              ) {
                existingGroup.parentCode = parentGroupCode;
              }
            }

            const { recurrence, note } = mapRecurrence(parsed.weekNote, parsed.remarks);
            const lecturerRaw = cleanText(parsed.lecturer);
            const lecturerDisplayName = lecturerRaw.length > 0 ? lecturerRaw : null;
            const lecturerNames = lecturerDisplayName
              ? splitLecturerName(lecturerDisplayName, format)
              : null;

            entries.push({
              row: excelRow,
              weekday,
              subjectName: cleanText(parsed.subject),
              subjectCode: generateSubjectCode(parsed.subject),
              lecturerDisplayName,
              lecturerFirstName: lecturerNames ? lecturerNames.firstName : null,
              lecturerLastName: lecturerNames ? lecturerNames.lastName : null,
              classType,
              classTypeRaw: parsed.kindRaw,
              groupCode,
              parentGroupCode,
              groupKind,
              roomCode: parsed.deliveryMode === 'online' ? null : (parsed.room?.trim() || null),
              deliveryMode: parsed.deliveryMode === 'online' ? 'ONLINE' : 'IN_PERSON',
              startTime: parsed.time.start!,
              endTime: parsed.time.end!,
              recurrence,
              recurrenceNote: note,
            });
          }
        }
      }
    }
  }

  if (entries.length === 0 && errors.length === 0) {
    throw new InvalidXlsxError('Workbook contains no timetable entries');
  }

  return {
    format,
    entries,
    errors,
    warnings,
    groups: [...groupMap.values()],
  };
}
