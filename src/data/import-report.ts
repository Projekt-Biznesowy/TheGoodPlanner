import type { ParsedZajecia, StructuredPlan } from '@/data/plan-parser';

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
  errorsSectionTitle: 'BŁĘDY W PLIKU',
  fixAndReuploadNote:
    'Popraw te wiersze w pliku i wgraj go jeszcze raz. Obecny plan semestru działa bez zmian.',
  reuploadButtonLabel: 'Wgraj poprawiony plik',
  replaceButtonLabel: 'Zastąp plan semestru',
  pickOtherButtonLabel: 'Wybierz inny plik',
  doneButtonLabel: 'Wróć do panelu',
} as const;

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

function validateParsedEntry(entry: ParsedZajecia, row: number): ImportRowError[] {
  const errors: ImportRowError[] = [];

  if (!entry.przedmiot.trim()) {
    errors.push({
      id: `err-${row}-subject`,
      row,
      problem: 'Brak nazwy przedmiotu',
      column: 'Kolumna „Przedmiot” jest pusta',
    });
  }

  if (!entry.godzina.od || !entry.godzina.do) {
    errors.push({
      id: `err-${row}-time`,
      row,
      problem: 'Niepoprawne godziny zajęć',
      column: 'Kolumna „Godziny” ma błędny zakres',
    });
  }

  if (entry.sposob === 'stacjonarnie' && (!entry.sala || !entry.sala.trim())) {
    errors.push({
      id: `err-${row}-room`,
      row,
      problem: 'Brak sali',
      column: 'Kolumna „Sala” jest pusta',
    });
  }

  if (!entry.prowadzacy.trim()) {
    errors.push({
      id: `err-${row}-lecturer`,
      row,
      problem: 'Brak prowadzącego',
      column: 'Kolumna „Prowadzący” jest pusta',
    });
  }

  if (!entry.grupa || !entry.grupa.trim()) {
    errors.push({
      id: `err-${row}-group`,
      row,
      problem: 'Brak grupy',
      column: 'Kolumna „Grupa” jest pusta',
    });
  }

  return errors;
}

/**
 * Builds a SCRUM-76 per-row error report from the parser's StructuredPlan without modifying `plan-parser.ts`.
 * When `rawRows` is provided, its non-empty row count informs total checked rows; otherwise parsed entries are used.
 */
export function buildImportReport(
  structured: StructuredPlan | null,
  rawRows?: unknown[][],
): ImportReport {
  if (!structured || structured._meta.totalZajecia === 0) {
    const emptyRow = rawRows && rawRows.length > 0 ? Math.min(rawRows.length, 7) : 1;
    return {
      summary: {
        validCount: 0,
        errorCount: 1,
        groupCount: 0,
      },
      errors: [
        {
          id: `err-${emptyRow}-empty`,
          row: emptyRow,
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
