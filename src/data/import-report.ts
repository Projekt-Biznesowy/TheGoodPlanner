import * as XLSX from 'xlsx';

import { formatFileSize } from '@/data/import-file';
import {
  parseInfCell,
  parseMatCell,
  type ParsedZajecia,
  type StructuredPlan,
} from '@/data/plan-parser';
import type {
  PlanImportError,
  PlanImportProgress,
  PlanImportProgressPhase,
  XlsxImportResponse,
} from '@/services/plan-import-types';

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
  uploadingTitle: 'Wysyłanie pliku na serwer',
  uploadingSubtitle: 'Przesyłanie arkusza planu do serwera…',
  startingUploadLabel: 'Przygotowywanie wysyłki…',
  processingTitle: 'Serwer sprawdza i zapisuje plan',
  processingSubtitle: 'Walidacja wierszy, sal, godzin, grup i wykładowców na serwerze…',
  processingLabel: 'Serwer przetwarza i sprawdza plan…',
  errorsSectionTitle: 'BŁĘDY W PLIKU',
  warningsSectionTitle: 'OSTRZEŻENIA',
  fixAndReuploadNote:
    'Popraw te wiersze w pliku i wgraj go jeszcze raz. Obecny plan semestru działa bez zmian.',
  partialFixAndReuploadNote:
    'Popraw błędne wiersze w pliku i wgraj go ponownie, aby uzupełnić pominięte zajęcia.',
  reuploadButtonLabel: 'Wgraj poprawiony plik',
  replaceButtonLabel: 'Zastąp plan semestru',
  pickOtherButtonLabel: 'Wybierz inny plik',
  retryButtonLabel: 'Spróbuj ponownie',
  doneButtonLabel: 'Wróć do panelu',
  offlineTitle: 'Jesteś offline',
  offlineMessage:
    'Bez połączenia z internetem nie można wysłać pliku na serwer. Wybrany plik pozostaje gotowy — wyślesz go po odzyskaniu sieci.',
  offlineButtonLabel: 'Wyślesz po połączeniu z internetem',
  uploadingCancelHint:
    'Obecny plan działa bez zmian, dopóki serwer nie zapisze nowego pliku. Przycisk „Zmień” przerywa wysyłanie po stronie aplikacji.',
  processingCancelHint:
    'Plik został już wysłany na serwer. Przycisk „Zmień” zamyka podgląd w aplikacji, ale nie zatrzymuje przetwarzania ani zapisu po stronie serwera.',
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

export type BackendImportReportItemSeverity = 'error' | 'warning';

export interface BackendImportReportItem {
  id: string;
  severity: BackendImportReportItemSeverity;
  row: number | null;
  problem: string;
  column: string | null;
  raw: string;
  file?: string;
  page?: number;
}

export type ImportSummaryTileTone = 'default' | 'success' | 'warning' | 'danger';

export interface ImportSummaryTile {
  value: string;
  label: string;
  tone: ImportSummaryTileTone;
}

export interface BackendImportSummary {
  validCount: number;
  errorCount: number;
  warningCount: number;
}

export type BackendImportOutcome = 'completed' | 'completed-with-errors' | 'error';

export type BackendImportAction = 'reupload-corrected' | 'done';

export type BackendImportStatusTone = 'success' | 'warning' | 'danger';

export interface BackendImportStatusCard {
  tone: BackendImportStatusTone;
  title: string;
  description: string;
  versionLabel: string;
}

export interface BackendImportReport {
  importId: string;
  cohortId: string;
  fileName: string;
  fileSize: number;
  planVersion: number;
  planVersionLabel: string;
  planHash: string;
  completedAt: string;
  outcome: BackendImportOutcome;
  planReplaced: boolean;
  simulated: boolean;
  summary: BackendImportSummary;
  tiles: [ImportSummaryTile, ImportSummaryTile, ImportSummaryTile];
  statusCard: BackendImportStatusCard;
  errors: BackendImportReportItem[];
  warnings: BackendImportReportItem[];
  fixAndReuploadNote: string | null;
  primaryAction: BackendImportAction;
}

export interface PlanImportProgressPresentation {
  phase: PlanImportProgressPhase;
  title: string;
  subtitle: string;
  label: string;
  percent: number;
  indeterminate: boolean;
}

export interface PlanImportErrorCopy {
  code: PlanImportError;
  title: string;
  description: string;
  hint?: string;
  retryable: boolean;
  requiresSignIn: boolean;
  outcomeUncertain: boolean;
}

const BACKEND_ROW_REPORT_PATTERN = /^w\.\s*(\d+)\s*·\s*([^·]+?)(?:\s*·\s*(.+))?$/i;
const BACKEND_PDF_REPORT_PATTERN = /^(.+?\.pdf)\s*·\s*s\.\s*(\d+)\s*·\s*([^·]+?)(?:\s*·\s*(.+))?$/i;

/** Parses a single backend error or warning line, falling back to raw text when unstructured. */
export function parseBackendReportMessage(
  rawMessage: string,
  severity: BackendImportReportItemSeverity,
  index: number,
): BackendImportReportItem {
  const trimmed = rawMessage.trim();
  if (!trimmed) {
    return {
      id: `${severity}-${index}`,
      severity,
      row: null,
      problem: severity === 'error' ? 'Nieznany błąd w pliku' : 'Nieznane ostrzeżenie w pliku',
      column: null,
      raw: rawMessage,
    };
  }

  const match = trimmed.match(BACKEND_ROW_REPORT_PATTERN);
  if (match) {
    const row = Number(match[1]);
    const problem = match[2].trim();
    if (Number.isSafeInteger(row) && row > 0 && problem) {
      return {
        id: `${severity}-${index}-r${row}`,
        severity,
        row,
        problem,
        column: match[3]?.trim() || null,
        raw: rawMessage,
      };
    }
  }

  const pdfMatch = trimmed.match(BACKEND_PDF_REPORT_PATTERN);
  if (pdfMatch) {
    const page = Number(pdfMatch[2]);
    const problem = pdfMatch[3].trim();
    if (Number.isSafeInteger(page) && page > 0 && problem) {
      return {
        id: `${severity}-${index}-p${page}`,
        severity,
        row: null,
        problem,
        column: pdfMatch[4]?.trim() || null,
        raw: rawMessage,
        file: pdfMatch[1].trim(),
        page,
      };
    }
  }

  return {
    id: `${severity}-${index}`,
    severity,
    row: null,
    problem: trimmed,
    column: null,
    raw: rawMessage,
  };
}

export function parseBackendReportItems(
  messages: readonly string[],
  severity: BackendImportReportItemSeverity,
): BackendImportReportItem[] {
  return messages.map((message, index) => parseBackendReportMessage(message, severity, index));
}

export function formatBackendReportItem(
  item: Pick<BackendImportReportItem, 'row' | 'problem' | 'column'> &
    Partial<Pick<BackendImportReportItem, 'file' | 'page'>>,
): string {
  if (item.file && item.page !== undefined) {
    const place = `${item.file} · s. ${item.page}`;
    return item.column ? `${place} · ${item.problem} · ${item.column}` : `${place} · ${item.problem}`;
  }
  if (item.row !== null && item.column) {
    return `w. ${item.row} · ${item.problem} · ${item.column}`;
  }
  if (item.row !== null) {
    return `w. ${item.row} · ${item.problem}`;
  }
  if (item.column) {
    return `${item.problem} · ${item.column}`;
  }
  return item.problem;
}

export function formatBackendSummaryTiles(
  summary: BackendImportSummary,
): [ImportSummaryTile, ImportSummaryTile, ImportSummaryTile] {
  return [
    { value: String(summary.validCount), label: 'poprawnych', tone: 'default' },
    {
      value: String(summary.errorCount),
      label: 'błędów',
      tone: summary.errorCount > 0 ? 'danger' : 'success',
    },
    {
      value: String(summary.warningCount),
      label: 'ostrzeżeń',
      tone: summary.warningCount > 0 ? 'warning' : 'default',
    },
  ];
}

function formatClassEntryCountPl(count: number): string {
  if (count === 1) {
    return '1 wpis zajęć';
  }
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) {
    return `${count} wpisy zajęć`;
  }
  return `${count} wpisów zajęć`;
}

/** Adapts `POST /imports/xlsx` or `POST /imports/pdf` response into summary tiles, status card, and row lists. */
export function adaptBackendImportReport(
  response: XlsxImportResponse,
  options?: { simulated?: boolean },
): BackendImportReport {
  const simulated = Boolean(options?.simulated);
  const validCount = Math.max(0, response.newCount);
  const errors = parseBackendReportItems(response.report.errors, 'error');
  const warnings = parseBackendReportItems(response.report.warnings, 'warning');
  const summary: BackendImportSummary = {
    validCount,
    errorCount: errors.length,
    warningCount: warnings.length,
  };
  const tiles = formatBackendSummaryTiles(summary);
  const planVersionLabel = simulated ? 'TRYB DEMO' : `v${response.planVersion}`;

  if (simulated) {
    const outcome: BackendImportOutcome =
      response.status === 'COMPLETED'
        ? errors.length === 0
          ? 'completed'
          : 'completed-with-errors'
        : 'error';
    return {
      importId: response.importId,
      cohortId: response.cohortId,
      fileName: response.fileName,
      fileSize: response.fileSize,
      planVersion: response.planVersion,
      planVersionLabel,
      planHash: response.planHash,
      completedAt: response.completedAt,
      outcome,
      planReplaced: false,
      simulated: true,
      summary,
      tiles,
      statusCard: {
        tone: 'warning',
        title: 'Symulacja importu — plan nie został zapisany',
        description: `Brak skonfigurowanego serwera (EXPO_PUBLIC_API_URL) — wynik ma charakter demonstracyjny (${formatClassEntryCountPl(validCount)}). Plan semestru nie został zapisany na serwerze.`,
        versionLabel: 'TRYB DEMO',
      },
      errors,
      warnings,
      fixAndReuploadNote: errors.length > 0 ? IMPORT_REPORT_COPY.partialFixAndReuploadNote : null,
      primaryAction: outcome === 'completed' ? 'done' : 'reupload-corrected',
    };
  }

  if (response.status === 'COMPLETED' && errors.length === 0) {
    return {
      importId: response.importId,
      cohortId: response.cohortId,
      fileName: response.fileName,
      fileSize: response.fileSize,
      planVersion: response.planVersion,
      planVersionLabel,
      planHash: response.planHash,
      completedAt: response.completedAt,
      outcome: 'completed',
      planReplaced: true,
      simulated: false,
      summary,
      tiles,
      statusCard: {
        tone: 'success',
        title: 'Plan semestru został zastąpiony',
        description:
          warnings.length > 0
            ? `Zapisano ${formatClassEntryCountPl(validCount)} w wersji ${planVersionLabel} (${warnings.length} do weryfikacji w ostrzeżeniach). Wybory grup studentów zostały zachowane.`
            : `Zapisano ${formatClassEntryCountPl(validCount)} w wersji ${planVersionLabel}. Wybory grup studentów zostały zachowane.`,
        versionLabel: planVersionLabel,
      },
      errors,
      warnings,
      fixAndReuploadNote: null,
      primaryAction: 'done',
    };
  }

  if (response.status === 'COMPLETED' && errors.length > 0) {
    return {
      importId: response.importId,
      cohortId: response.cohortId,
      fileName: response.fileName,
      fileSize: response.fileSize,
      planVersion: response.planVersion,
      planVersionLabel,
      planHash: response.planHash,
      completedAt: response.completedAt,
      outcome: 'completed-with-errors',
      planReplaced: true,
      simulated: false,
      summary,
      tiles,
      statusCard: {
        tone: 'warning',
        title: 'Plan zaktualizowany z błędami',
        description: `Zapisano ${formatClassEntryCountPl(validCount)} w wersji ${planVersionLabel}, ale część wierszy została pominięta. Wybory grup studentów zostały zachowane.`,
        versionLabel: planVersionLabel,
      },
      errors,
      warnings,
      fixAndReuploadNote: IMPORT_REPORT_COPY.partialFixAndReuploadNote,
      primaryAction: 'reupload-corrected',
    };
  }

  return {
    importId: response.importId,
    cohortId: response.cohortId,
    fileName: response.fileName,
    fileSize: response.fileSize,
    planVersion: response.planVersion,
    planVersionLabel,
    planHash: response.planHash,
    completedAt: response.completedAt,
    outcome: 'error',
    planReplaced: false,
    simulated: false,
    summary,
    tiles,
    statusCard: {
      tone: 'danger',
      title: 'Import nie zastąpił obecnego planu',
      description: `Nie udało się zapisać żadnych zajęć z pliku. Obecny plan (${planVersionLabel}) działa bez zmian.`,
      versionLabel: planVersionLabel,
    },
    errors,
    warnings,
    fixAndReuploadNote: IMPORT_REPORT_COPY.fixAndReuploadNote,
    primaryAction: 'reupload-corrected',
  };
}

export function formatPlanUploadProgress(progress: PlanImportProgress): string {
  if (progress.phase === 'processing') {
    return IMPORT_REPORT_COPY.processingLabel;
  }
  if (progress.percent !== null) {
    const percent = Math.min(100, Math.max(0, Math.round(progress.percent)));
    return `Wysyłanie pliku… ${percent}%`;
  }
  if (progress.loadedBytes > 0) {
    return `Wysyłanie pliku… (${formatFileSize(progress.loadedBytes)})`;
  }
  return 'Wysyłanie pliku…';
}

export function getPlanImportProgressPresentation(
  progress: PlanImportProgress | null,
): PlanImportProgressPresentation {
  if (progress === null) {
    return {
      phase: 'uploading',
      title: IMPORT_REPORT_COPY.uploadingTitle,
      subtitle: IMPORT_REPORT_COPY.uploadingSubtitle,
      label: IMPORT_REPORT_COPY.startingUploadLabel,
      percent: 0,
      indeterminate: true,
    };
  }

  if (progress.phase === 'processing') {
    return {
      phase: 'processing',
      title: IMPORT_REPORT_COPY.processingTitle,
      subtitle: IMPORT_REPORT_COPY.processingSubtitle,
      label: IMPORT_REPORT_COPY.processingLabel,
      percent: 100,
      indeterminate: true,
    };
  }

  const percent =
    progress.percent !== null ? Math.min(100, Math.max(0, Math.round(progress.percent))) : 0;

  return {
    phase: 'uploading',
    title: IMPORT_REPORT_COPY.uploadingTitle,
    subtitle: IMPORT_REPORT_COPY.uploadingSubtitle,
    label: formatPlanUploadProgress(progress),
    percent,
    indeterminate: progress.percent === null,
  };
}

export const PLAN_IMPORT_ERROR_COPY: Record<PlanImportError, PlanImportErrorCopy> = {
  'api-not-configured': {
    code: 'api-not-configured',
    title: 'Brak konfiguracji serwera',
    description: 'Aplikacja nie ma skonfigurowanego adresu serwera, więc nie można wysłać pliku.',
    hint: 'Skonfiguruj poprawny adres HTTPS API aplikacji (EXPO_PUBLIC_API_URL; HTTP jest dozwolone tylko lokalnie) i uruchom ją ponownie.',
    retryable: false,
    requiresSignIn: false,
    outcomeUncertain: false,
  },
  'cohort-not-configured': {
    code: 'cohort-not-configured',
    title: 'Brak skonfigurowanego rocznika',
    description: 'Aplikacja nie ma ustawionego docelowego rocznika dla importu.',
    hint: 'Ustaw poprawny identyfikator rocznika (EXPO_PUBLIC_DEFAULT_COHORT_ID) i uruchom aplikację ponownie.',
    retryable: false,
    requiresSignIn: false,
    outcomeUncertain: false,
  },
  'invalid-input': {
    code: 'invalid-input',
    title: 'Nieprawidłowe dane importu',
    description: 'Serwer odrzucił żądanie, ponieważ plik lub dane formularza są niekompletne.',
    hint: 'Wybierz plik planu ponownie i spróbuj jeszcze raz.',
    retryable: false,
    requiresSignIn: false,
    outcomeUncertain: false,
  },
  unauthorized: {
    code: 'unauthorized',
    title: 'Sesja wygasła',
    description: 'Twoja sesja administratora wygasła lub jest nieprawidłowa. Zaloguj się ponownie, aby wgrać plan.',
    retryable: false,
    requiresSignIn: true,
    outcomeUncertain: false,
  },
  forbidden: {
    code: 'forbidden',
    title: 'Brak uprawnień do importu',
    description: 'Tylko konto z rolą administratora może importować plan semestru.',
    retryable: false,
    requiresSignIn: false,
    outcomeUncertain: false,
  },
  'not-found': {
    code: 'not-found',
    title: 'Nie znaleziono docelowego rocznika',
    description: 'Serwer nie znalazł rocznika przypisanego do tego importu. Obecny plan nie został zmieniony.',
    hint: 'Sprawdź, czy rocznik istnieje w bazie danych, i spróbuj ponownie.',
    retryable: true,
    requiresSignIn: false,
    outcomeUncertain: false,
  },
  'file-too-large': {
    code: 'file-too-large',
    title: 'Plik jest za duży',
    description: 'Serwer odrzucił plik, ponieważ przekracza limit rozmiaru 10 MB.',
    hint: 'Zmniejsz rozmiar pliku i wybierz inny plik. Obecny plan działa bez zmian.',
    retryable: false,
    requiresSignIn: false,
    outcomeUncertain: false,
  },
  'invalid-xlsx': {
    code: 'invalid-xlsx',
    title: 'Nieprawidłowy plik planu PK',
    description: 'Plik jest uszkodzony, ma niewłaściwy format albo nie zawiera sekcji pasującej do docelowego rocznika.',
    hint: 'Sprawdź strukturę arkusza XLSX/XLS w formacie PK i wybierz poprawiony plik. Obecny plan działa bez zmian.',
    retryable: false,
    requiresSignIn: false,
    outcomeUncertain: false,
  },
  'invalid-pdf': {
    code: 'invalid-pdf',
    title: 'Plik nie jest poprawnym PDF-em',
    description: 'Co najmniej jeden plik nie ma rozszerzenia .pdf albo jest uszkodzony i serwer nie rozpoznał w nim dokumentu PDF.',
    hint: 'Wybierz oryginalny plik PDF planu pobrany ze strony wydziału. Obecny plan działa bez zmian.',
    retryable: false,
    requiresSignIn: false,
    outcomeUncertain: false,
  },
  'pdf-no-text-layer': {
    code: 'pdf-no-text-layer',
    title: 'PDF to skan bez tekstu',
    description: 'Ten PDF to skan bez warstwy tekstowej, więc nie da się z niego odczytać zajęć.',
    hint: 'Wgraj PDF z tekstem (taki, w którym można zaznaczyć i skopiować tekst) albo plik XLSX. Obecny plan działa bez zmian.',
    retryable: false,
    requiresSignIn: false,
    outcomeUncertain: false,
  },
  'pdf-unknown-layout': {
    code: 'pdf-unknown-layout',
    title: 'PDF nie pasuje do wybranego układu',
    description: 'Tekst w pliku nie wygląda na wybrany układ planu (siatka IMF albo karty FK Planer).',
    hint: 'Sprawdź, czy wybrano właściwy układ dla tego pliku, i spróbuj ponownie. Obecny plan działa bez zmian.',
    retryable: false,
    requiresSignIn: false,
    outcomeUncertain: false,
  },
  'pdf-reader-timeout': {
    code: 'pdf-reader-timeout',
    title: 'Odczyt PDF trwał za długo',
    description: 'Serwer przerwał odczytywanie PDF, bo odczyt przekroczył limit czasu. Nic nie zostało zapisane.',
    hint: 'Spróbuj ponownie za chwilę. Obecny plan działa bez zmian.',
    retryable: true,
    requiresSignIn: false,
    outcomeUncertain: false,
  },
  unavailable: {
    code: 'unavailable',
    title: 'Serwer jest zajęty',
    description: 'Serwer właśnie czyta inne pliki PDF. Spróbuj ponownie za chwilę.',
    hint: 'Nic nie zostało zapisane, a obecny plan działa bez zmian.',
    retryable: true,
    requiresSignIn: false,
    outcomeUncertain: false,
  },
  'server-error': {
    code: 'server-error',
    title: 'Błąd serwera podczas importu',
    description: 'Serwer zwrócił błąd lub niepełną odpowiedź. Nie udało się potwierdzić, czy nowy plan został zapisany.',
    hint: 'Sprawdź aktualny plan przed ponowną próbą, aby uniknąć niezamierzonego powtórzenia importu.',
    retryable: true,
    requiresSignIn: false,
    outcomeUncertain: true,
  },
  'network-error': {
    code: 'network-error',
    title: 'Brak połączenia z serwerem',
    description: 'Utracono połączenie lub przekroczono czas odpowiedzi. Jeśli plik zdążył dotrzeć na serwer, import mógł zostać zapisany.',
    hint: 'Sprawdź połączenie oraz aktualny plan przed ponowną próbą.',
    retryable: true,
    requiresSignIn: false,
    outcomeUncertain: true,
  },
  aborted: {
    code: 'aborted',
    title: 'Przerwano wysyłanie pliku',
    description: 'Wysyłanie zostało przerwane po stronie aplikacji. Jeśli plik zdążył dotrzeć na serwer, import mógł mimo to zostać zapisany.',
    hint: 'Sprawdź aktualny plan przed ewentualnym ponownym wysłaniem tego pliku.',
    retryable: true,
    requiresSignIn: false,
    outcomeUncertain: true,
  },
};

export function getPlanImportErrorCopy(error: PlanImportError): PlanImportErrorCopy {
  return PLAN_IMPORT_ERROR_COPY[error];
}
