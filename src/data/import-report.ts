import * as XLSX from 'xlsx';

import {
  parseInfCell,
  parseMatCell,
  type ParsedZajecia,
  type StructuredPlan,
} from '@/data/plan-parser';

export interface ImportRowError {
  id: string;
  row: number;
  problem: string;
  column: string;
}

export interface ImportSummary {
  validCount: number;
  errorCount: number;
  groupCount: number;
}

export interface ImportCheckProgress {
  checkedRows: number;
  totalRows: number;
  percent: number;
}

export interface ImportReport {
  summary: ImportSummary;
  errors: ImportRowError[];
}

export type ImportResultAction = 'replace' | 'reupload-corrected' | 'pick-other' | 'done';

export const IMPORT_REPORT_COPY = {
  checkingTitle: 'Parser sprawdza plik',
  checkingSubtitle: 'Walidacja struktury tabeli, sal, godzin, grup i wykładowców…',
  readingFileLabel: 'Odczytywanie pliku…',
  errorsSectionTitle: 'BŁĘDY W PLIKU',
  fixAndReuploadNote:
    'Popraw te wiersze w pliku i wgraj go jeszcze raz. Obecny plan semestru działa bez zmian.',
  reuploadButtonLabel: 'Wgraj poprawiony plik',
  replaceButtonLabel: 'Zastąp plan semestru',
  pickOtherButtonLabel: 'Wybierz inny plik',
  doneButtonLabel: 'Wróć do panelu',
} as const;

const DAYS_PL = ['PONIEDZIAŁEK', 'WTOREK', 'ŚRODA', 'CZWARTEK', 'PIĄTEK', 'SOBOTA', 'NIEDZIELA'];

const LEGEND_PATTERN =
  /hala Czyżyny|Hala Kamienna|kobiety\/mężczyźni|budynek GIL|budynek WIEiK|budynek Houston|budynek WITCh|Działownia|Studium Języków Obcych|Podział godzin może ulec|INFORMACJE ORGANIZACYNE|PARKING|termin do ustalenia/i;

const TIME_AXIS_PATTERN = /^\d{1,2}[:.]\d{2}\s*[-–]\s*\d{1,2}[:.]\d{2}$/;
const HEADER_AXIS_PATTERN = /^(dzień|godzina|godziny)$/i;

export function formatImportRowError(error: Pick<ImportRowError, 'row' | 'problem' | 'column'>): string {
  return `w. ${error.row} · ${error.problem} · ${error.column}`;
}

export function formatImportProgress(progress: ImportCheckProgress): string {
  return `Sprawdzono ${progress.checkedRows} z ${progress.totalRows} wierszy (${progress.percent}%)`;
}

export function buildProgressSteps(totalRows: number, steps = 4): ImportCheckProgress[] {
  const safeTotal = Math.max(1, Math.round(totalRows));
  const safeSteps = Math.max(1, Math.round(steps));
  const list: ImportCheckProgress[] = [];

  for (let i = 1; i <= safeSteps; i += 1) {
    const ratio = i / safeSteps;
    const checkedRows = i === safeSteps ? safeTotal : Math.max(1, Math.round(safeTotal * ratio));
    const percent = i === safeSteps ? 100 : Math.min(99, Math.round((checkedRows / safeTotal) * 100));
    list.push({ checkedRows, totalRows: safeTotal, percent });
  }
  return list;
}

export function formatSummaryTiles(summary: ImportSummary): [
  { value: string; label: string; tone: 'default' },
  { value: string; label: string; tone: 'success' | 'danger' },
  { value: string; label: string; tone: 'default' },
] {
  return [
    { value: String(summary.validCount), label: 'poprawnych', tone: 'default' },
    {
      value: String(summary.errorCount),
      label: 'błędów',
      tone: summary.errorCount > 0 ? 'danger' : 'success',
    },
    { value: String(summary.groupCount), label: 'grup', tone: 'default' },
  ];
}

export function canReplaceSemesterPlan(
  report: ImportReport | null,
  hasFileError: boolean,
  replaced: boolean,
): boolean {
  if (hasFileError || replaced || !report) {
    return false;
  }
  return report.summary.errorCount === 0;
}

export function resolveImportResultActions(
  report: ImportReport | null,
  hasFileError: boolean,
  replaced: boolean,
): ImportResultAction {
  if (hasFileError) {
    return 'pick-other';
  }
  if (replaced) {
    return 'done';
  }
  if (!report || report.summary.errorCount > 0) {
    return 'reupload-corrected';
  }
  return 'replace';
}

/** Extracts raw 2D rows from the first sheet of an XLSX/XLS buffer without console side effects. */
export function extractSheetRows(input: ArrayBuffer | Uint8Array | string): unknown[][] {
  const isBase64 = typeof input === 'string';
  const wb = isBase64
    ? XLSX.read(input, { type: 'base64' })
    : XLSX.read(input, { type: 'array' });
  const sheetName = wb.SheetNames[0];
  if (!sheetName) {
    return [];
  }
  const sheet = wb.Sheets[sheetName];
  return XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1 });
}

function validateParsedEntry(entry: ParsedZajecia, row: number, suffix = ''): ImportRowError[] {
  const errors: ImportRowError[] = [];
  const key = suffix ? `${row}-${suffix}` : `${row}`;

  if (!entry.przedmiot.trim()) {
    errors.push({
      id: `err-${key}-subject`,
      row,
      problem: 'Brak nazwy przedmiotu',
      column: 'Kolumna „Przedmiot” jest pusta',
    });
  }

  if (!entry.godzina.od || !entry.godzina.do) {
    errors.push({
      id: `err-${key}-time`,
      row,
      problem: 'Niepoprawne godziny zajęć',
      column: 'Kolumna „Godziny” ma błędny zakres',
    });
  }

  if (entry.sposob === 'stacjonarnie' && (!entry.sala || !entry.sala.trim())) {
    errors.push({
      id: `err-${key}-room`,
      row,
      problem: 'Brak sali',
      column: 'Kolumna „Sala” jest pusta',
    });
  }

  if (!entry.prowadzacy.trim()) {
    errors.push({
      id: `err-${key}-lecturer`,
      row,
      problem: 'Brak prowadzącego',
      column: 'Kolumna „Prowadzący” jest pusta',
    });
  }

  if (!entry.grupa || !entry.grupa.trim()) {
    errors.push({
      id: `err-${key}-group`,
      row,
      problem: 'Brak grupy',
      column: 'Kolumna „Grupa” jest pusta',
    });
  }

  return errors;
}

function detectSheetFormat(rows: unknown[][]): 'inf' | 'mat' | 'unknown' {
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

function findSheetDayBoundaries(rows: unknown[][]): { day: string; startRow: number }[] {
  const boundaries: { day: string; startRow: number }[] = [];
  rows.forEach((row, r) => {
    if (!row) return;
    const cell0 = String(row[0] ?? '').trim();
    if (!DAYS_PL.includes(cell0)) return;
    const prev = boundaries[boundaries.length - 1];
    if (prev && prev.startRow >= r - 2 && prev.day === cell0) return;
    boundaries.push({ day: cell0, startRow: r });
  });
  return boundaries;
}

function diagnoseUnparsedCell(
  rawPart: string,
  format: 'inf' | 'mat' | 'unknown',
  excelRow: number,
  colIndex: number,
  partIndex: number,
  colGroup: string | null,
): ImportRowError {
  const id = `err-${excelRow}-c${colIndex}-p${partIndex}-unparsed`;
  const lines = rawPart
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  if (format !== 'mat' && lines.length >= 3 && /\d{1,2}:\d{2}[–-]\d{1,2}:\d{2}/.test(lines[2])) {
    return {
      id,
      row: excelRow,
      problem: 'Brak grupy lub przesunięty układ komórki',
      column: 'Wiersz z grupą w komórce jest pusty lub przesunięty',
    };
  }

  if (!/\d{1,2}[:.]\d{2}\s*[-–]\s*\d{1,2}[:.]\d{2}/.test(rawPart)) {
    return {
      id,
      row: excelRow,
      problem: 'Niepoprawne godziny zajęć',
      column: 'Kolumna „Godziny” ma błędny zakres lub brak czasu',
    };
  }

  return {
    id,
    row: excelRow,
    problem: 'Nieczytelny wpis zajęć',
    column: colGroup ? `Komórka grupy ${colGroup}` : 'Struktura komórki nie pasuje do szablonu PK',
  };
}

function inspectRawRows(
  rows: unknown[][],
  structured: StructuredPlan | null,
): ImportReport {
  const format = detectSheetFormat(rows);
  const dayBoundaries = findSheetDayBoundaries(rows);

  if (dayBoundaries.length === 0) {
    return {
      summary: { validCount: 0, errorCount: 1, groupCount: 0 },
      errors: [
        {
          id: 'err-1-empty',
          row: 1,
          problem: 'Brak rozpoznanych zajęć w arkuszu',
          column: 'Struktura arkusza nie pasuje do szablonu PK',
        },
      ],
    };
  }

  const firstDayRow = dayBoundaries[0].startRow;
  const groupHeaderRow = Math.max(0, firstDayRow - 1);
  const rawHeaders = (rows[groupHeaderRow] ?? []).map((cell) =>
    String(cell ?? '').replace(/\s+/g, ' ').trim(),
  );
  const groupHeaders: string[] = [];
  let lastGroup = '';
  for (let c = 0; c < rawHeaders.length; c += 1) {
    if (rawHeaders[c]) {
      lastGroup = rawHeaders[c];
    }
    groupHeaders[c] = lastGroup;
  }

  const errors: ImportRowError[] = [];
  const groups = new Set<string>();
  let validCount = 0;
  let inspectedCells = 0;

  for (let i = 0; i < dayBoundaries.length; i += 1) {
    const { startRow } = dayBoundaries[i];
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
          DAYS_PL.includes(trimmedCell) ||
          TIME_AXIS_PATTERN.test(trimmedCell) ||
          HEADER_AXIS_PATTERN.test(trimmedCell) ||
          LEGEND_PATTERN.test(trimmedCell)
        ) {
          continue;
        }

        const parts = format === 'inf' ? trimmedCell.split('\n\n') : [trimmedCell];
        const colGroup = groupHeaders[c] || null;

        parts.forEach((rawPart, partIndex) => {
          const part = rawPart.trim();
          if (!part || LEGEND_PATTERN.test(part)) {
            return;
          }
          inspectedCells += 1;

          const parsed =
            format === 'mat' ? parseMatCell(part, colGroup) : parseInfCell(part, colGroup);

          if (!parsed) {
            errors.push(diagnoseUnparsedCell(part, format, excelRow, c, partIndex, colGroup));
            return;
          }

          if (parsed.grupa && parsed.grupa.trim()) {
            groups.add(parsed.grupa.trim());
          }
          const entryErrors = validateParsedEntry(parsed, excelRow, `c${c}-p${partIndex}`);
          if (entryErrors.length === 0) {
            validCount += 1;
          } else {
            errors.push(...entryErrors);
          }
        });
      }
    }
  }

  if (inspectedCells === 0) {
    return {
      summary: { validCount: 0, errorCount: 1, groupCount: 0 },
      errors: [
        {
          id: 'err-1-empty',
          row: 1,
          problem: 'Brak rozpoznanych zajęć w arkuszu',
          column: 'Struktura arkusza nie pasuje do szablonu PK',
        },
      ],
    };
  }

  const groupCount = groups.size > 0 ? groups.size : structured?.wydzial.oferty.length ?? 0;

  return {
    summary: {
      validCount,
      errorCount: errors.length,
      groupCount,
    },
    errors,
  };
}

/**
 * Builds a SCRUM-76 per-row error report without modifying `plan-parser.ts`.
 * When `rawRows` is provided, rows are checked directly against their true 1-based Excel row numbers,
 * catching cells that `parsePlanToStructuredJson` would silently drop.
 */
export function buildImportReport(
  structured: StructuredPlan | null,
  rawRows?: unknown[][],
): ImportReport {
  if (rawRows && rawRows.length > 0) {
    return inspectRawRows(rawRows, structured);
  }

  if (!structured || structured._meta.totalZajecia === 0) {
    return {
      summary: {
        validCount: 0,
        errorCount: 1,
        groupCount: 0,
      },
      errors: [
        {
          id: 'err-1-empty',
          row: 1,
          problem: 'Brak rozpoznanych zajęć w arkuszu',
          column: 'Struktura arkusza nie pasuje do szablonu PK',
        },
      ],
    };
  }

  const errors: ImportRowError[] = [];
  const groups = new Set<string>();
  let validCount = 0;
  let rowIndex = 7;

  for (const oferta of structured.wydzial.oferty) {
    for (const day of oferta.plan) {
      for (const entry of day.zajecia) {
        if (entry.grupa && entry.grupa.trim()) {
          groups.add(entry.grupa.trim());
        }
        const entryErrors = validateParsedEntry(entry, rowIndex);
        if (entryErrors.length === 0) {
          validCount += 1;
        } else {
          errors.push(...entryErrors);
        }
        rowIndex += 1;
      }
    }
  }

  const groupCount = groups.size > 0 ? groups.size : structured.wydzial.oferty.length;

  return {
    summary: {
      validCount,
      errorCount: errors.length,
      groupCount,
    },
    errors,
  };
}
