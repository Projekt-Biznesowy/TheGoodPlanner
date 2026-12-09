import { describe, expect, test } from '@jest/globals';

import {
  adaptBackendImportReport,
  buildImportReport,
  buildProgressSteps,
  canReplaceSemesterPlan,
  formatBackendReportItem,
  formatBackendSummaryTiles,
  formatImportProgress,
  formatImportRowError,
  formatPlanUploadProgress,
  formatSummaryTiles,
  getPlanImportErrorCopy,
  getPlanImportProgressPresentation,
  IMPORT_REPORT_COPY,
  parseBackendReportItems,
  parseBackendReportMessage,
  PLAN_IMPORT_ERROR_COPY,
  resolveImportResultActions,
} from '@/data/import-report';
import type { StructuredPlan } from '@/data/plan-parser';
import type { PlanImportError, XlsxImportResponse } from '@/services/plan-import-types';

function makePlan(overrides?: Partial<StructuredPlan['wydzial']['oferty'][number]['plan'][number]['zajecia'][number]>): StructuredPlan {
  const entry = {
    przedmiot: 'Bazy danych',
    prowadzacy: 'dr Anna Nowak',
    rodzaj: 'L',
    grupa: 'GL1',
    sala: '2.14',
    sposob: 'stacjonarnie' as const,
    godzina: { od: '10:15', do: '11:45' },
    tydzien: 'co tydz.',
    uwagi: null,
    ...overrides,
  };

  return {
    wydzial: {
      nazwa: 'Wydział Informatyki i Matematyki',
      oferty: [
        {
          id: 'inf-1-sem-3',
          etykieta: 'I st. sem. 3',
          stopien: 1,
          semestr: 3,
          kierunek: 'Informatyka',
          specjalnosc: null,
          plan: [{ dzien: 'poniedzialek', zajecia: [entry] }],
        },
      ],
    },
    _meta: {
      sourceFile: 'plan.xlsx',
      parsedAt: '2026-11-30T10:00:00.000Z',
      totalZajecia: 1,
      formatDetected: 'inf',
    },
  };
}

describe('formatting and progress helpers', () => {
  test('formats per-row error string as in the prototype', () => {
    expect(
      formatImportRowError({
        row: 214,
        problem: 'Brak sali',
        column: 'Kolumna „Sala” jest pusta',
      }),
    ).toBe('w. 214 · Brak sali · Kolumna „Sala” jest pusta');
  });

  test('builds progressive row checking steps ending at 100%', () => {
    const steps = buildProgressSteps(240, 4);
    expect(steps).toEqual([
      { checkedRows: 60, totalRows: 240, percent: 25 },
      { checkedRows: 120, totalRows: 240, percent: 50 },
      { checkedRows: 180, totalRows: 240, percent: 75 },
      { checkedRows: 240, totalRows: 240, percent: 100 },
    ]);
    expect(formatImportProgress(steps[1])).toBe('Sprawdzono 120 z 240 wierszy (50%)');
  });
});

describe('buildImportReport from structured fallback', () => {
  test('produces zero errors and enables replace on a valid plan', () => {
    const report = buildImportReport(makePlan());
    expect(report.summary).toEqual({ validCount: 1, errorCount: 0, groupCount: 1 });
    expect(report.errors).toEqual([]);
    expect(canReplaceSemesterPlan(report, false, false)).toBe(true);
    expect(resolveImportResultActions(report, false, false)).toBe('replace');
    expect(formatSummaryTiles(report.summary)).toEqual([
      { value: '1', label: 'poprawnych', tone: 'default' },
      { value: '0', label: 'błędów', tone: 'success' },
      { value: '1', label: 'grup', tone: 'default' },
    ]);
  });

  test('reports row errors for missing room, lecturer, or group and blocks plan replacement', () => {
    const report = buildImportReport(makePlan({ sala: null, prowadzacy: '', grupa: null }));
    expect(report.summary.errorCount).toBe(3);
    expect(report.summary.validCount).toBe(0);
    expect(report.errors.map((e) => e.problem)).toEqual([
      'Brak sali',
      'Brak prowadzącego',
      'Brak grupy',
    ]);
    expect(canReplaceSemesterPlan(report, false, false)).toBe(false);
    expect(resolveImportResultActions(report, false, false)).toBe('reupload-corrected');
    expect(formatSummaryTiles(report.summary)[1]).toEqual({
      value: '3',
      label: 'błędów',
      tone: 'danger',
    });
  });

  test('allows online classes without a room', () => {
    const report = buildImportReport(makePlan({ sposob: 'online', sala: null }));
    expect(report.summary.errorCount).toBe(0);
    expect(canReplaceSemesterPlan(report, false, false)).toBe(true);
  });

  test('reports an error when the parsed plan is null or empty', () => {
    const report = buildImportReport(null);
    expect(report.summary.errorCount).toBe(1);
    expect(canReplaceSemesterPlan(report, false, false)).toBe(false);
    expect(resolveImportResultActions(report, true, false)).toBe('pick-other');
    expect(resolveImportResultActions(report, false, true)).toBe('done');
    expect(IMPORT_REPORT_COPY.reuploadButtonLabel).toBe('Wgraj poprawiony plik');
  });
});

describe('buildImportReport from real 2D spreadsheet rows', () => {
  const infHeaderRows: unknown[][] = [
    ['WYDZIAŁ INFORMATYKI'],
    [],
    [],
    [],
    ['', '', 'I st. sem. 3'],
    ['', '', 'GL1', 'GL2'],
  ];

  test('assigns exact 1-based Excel row numbers even when multiple groups share the same row', () => {
    const rows: unknown[][] = [
      ...infHeaderRows,
      [
        'PONIEDZIAŁEK',
        '10:15-11:45',
        'Bazy danych — L\n\nGL1\n10:15–11:45 · s. \nco tydz.',
        'Sieci komputerowe — C\n\nGL2\n10:15–11:45 · s. \nco tydz.',
      ],
    ];

    const report = buildImportReport(null, rows);
    expect(report.summary.errorCount).toBe(4);
    expect(report.errors.every((e) => e.row === 7)).toBe(true);
  });

  test('catches damaged INF cell with missing group line that plan-parser silently skips', () => {
    const rows: unknown[][] = [
      ...infHeaderRows,
      [
        'PONIEDZIAŁEK',
        '10:15-11:45',
        'Bazy danych — L\ndr Anna Nowak\n10:15–11:45 · s. 2.14\nco tydz.',
        'Sieci komputerowe — C\nmgr Piotr Lis\nGL2\n10:15–11:45 · s. 3.05\nco tydz.',
      ],
    ];

    const report = buildImportReport(null, rows);
    expect(report.summary.validCount).toBe(1);
    expect(report.summary.errorCount).toBe(1);
    expect(report.errors[0]).toMatchObject({
      row: 7,
      problem: 'Brak grupy lub przesunięty układ komórki',
    });
    expect(canReplaceSemesterPlan(report, false, false)).toBe(false);
  });

  test('catches MAT cell with missing time range at its real Excel row', () => {
    const matRows: unknown[][] = [
      ['WYDZIAŁ MATEMATYKI'],
      [],
      [],
      [],
      [],
      [],
      [],
      [],
      ['', '', 'I stopień'],
      ['', '', 'ROK I'],
      ['', '', 'gr. 1'],
      [
        'PONIEDZIAŁEK',
        '8:15-9:45',
        'Analiza matematyczna - W     dr Jan Kowalski     s. 101',
      ],
    ];

    const report = buildImportReport(null, matRows);
    expect(report.summary.errorCount).toBe(1);
    expect(report.errors[0]).toMatchObject({
      row: 12,
      problem: 'Niepoprawne godziny zajęć',
    });
    expect(canReplaceSemesterPlan(report, false, false)).toBe(false);
  });

  test('accepts clean INF 2D rows with accurate group count', () => {
    const rows: unknown[][] = [
      ...infHeaderRows,
      [
        'PONIEDZIAŁEK',
        '10:15-11:45',
        'Bazy danych — L\ndr Anna Nowak\nGL1\n10:15–11:45 · s. 2.14\nco tydz.',
        'Sieci komputerowe — C\nmgr Piotr Lis\nGL2\n10:15–11:45 · s. 3.05\nco tydz.',
      ],
    ];

    const report = buildImportReport(null, rows);
    expect(report.summary).toEqual({ validCount: 2, errorCount: 0, groupCount: 2 });
    expect(canReplaceSemesterPlan(report, false, false)).toBe(true);
  });
});

function makeBackendResponse(overrides?: Partial<XlsxImportResponse>): XlsxImportResponse {
  return {
    importId: '22222222-2222-4222-8222-222222222201',
    cohortId: '11111111-1111-4111-8111-111111111101',
    status: 'COMPLETED',
    fileName: 'plan_informatyka_sem3_2026.xlsx',
    fileSize: 48210,
    fileSha256: '9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08',
    newCount: 14,
    changedCount: 0,
    conflictCount: 0,
    planVersion: 4,
    planHash: 'sha256:4a7f9c2e1b8d0f3a',
    report: {
      warnings: [],
      errors: [],
    },
    completedAt: '2026-12-08T10:15:00.000Z',
    ...overrides,
  };
}

describe('format-neutral error hints', () => {
  test('invalid-input and file-too-large hints do not mention spreadsheets', () => {
    for (const code of ['invalid-input', 'file-too-large'] as const) {
      expect(getPlanImportErrorCopy(code).hint ?? '').not.toMatch(/XLSX|XLS|arkusz/i);
    }
  });
});

describe('parseBackendReportMessage, parseBackendReportItems, and formatBackendReportItem', () => {
  test('parses standard 3-part backend error string and formats identically', () => {
    const raw = 'w. 214 · Brak sali · Kolumna „Sala” jest pusta';
    const item = parseBackendReportMessage(raw, 'error', 0);

    expect(item).toEqual({
      id: 'error-0-r214',
      severity: 'error',
      row: 214,
      problem: 'Brak sali',
      column: 'Kolumna „Sala” jest pusta',
      raw,
    });
    expect(formatBackendReportItem(item)).toBe(raw);
  });

  test('parses 2-part backend message with null column and formats without trailing separator', () => {
    const raw = 'w. 14 · Brak sali';
    const item = parseBackendReportMessage(raw, 'warning', 2);

    expect(item).toEqual({
      id: 'warning-2-r14',
      severity: 'warning',
      row: 14,
      problem: 'Brak sali',
      column: null,
      raw,
    });
    expect(formatBackendReportItem(item)).toBe('w. 14 · Brak sali');
  });

  test('preserves extra middle-dot characters inside the column segment', () => {
    const raw = 'w. 18 · Nieczytelny wpis zajęć · Komórka grupy GL1 · Kolumna C';
    const item = parseBackendReportMessage(raw, 'error', 1);

    expect(item).toEqual({
      id: 'error-1-r18',
      severity: 'error',
      row: 18,
      problem: 'Nieczytelny wpis zajęć',
      column: 'Komórka grupy GL1 · Kolumna C',
      raw,
    });
    expect(formatBackendReportItem(item)).toBe(raw);
  });

  test('falls back gracefully for unstructured raw strings and non-positive row numbers', () => {
    const rawPlain = 'Błąd ogólny parsera';
    const plainItem = parseBackendReportMessage(rawPlain, 'error', 0);
    expect(plainItem).toEqual({
      id: 'error-0',
      severity: 'error',
      row: null,
      problem: 'Błąd ogólny parsera',
      column: null,
      raw: rawPlain,
    });
    expect(formatBackendReportItem(plainItem)).toBe('Błąd ogólny parsera');

    const rawZeroRow = 'w. 0 · Niepoprawny wiersz · Kolumna A';
    const zeroRowItem = parseBackendReportMessage(rawZeroRow, 'error', 1);
    expect(zeroRowItem).toEqual({
      id: 'error-1',
      severity: 'error',
      row: null,
      problem: rawZeroRow,
      column: null,
      raw: rawZeroRow,
    });
  });

  test('preserves blank or whitespace strings with a Polish fallback instead of dropping them', () => {
    const blankError = parseBackendReportMessage('   ', 'error', 0);
    const blankWarning = parseBackendReportMessage('', 'warning', 1);

    expect(blankError).toEqual({
      id: 'error-0',
      severity: 'error',
      row: null,
      problem: 'Nieznany błąd w pliku',
      column: null,
      raw: '   ',
    });
    expect(blankWarning).toEqual({
      id: 'warning-1',
      severity: 'warning',
      row: null,
      problem: 'Nieznane ostrzeżenie w pliku',
      column: null,
      raw: '',
    });
  });

  test('parses a pdf warning into file, page, problem and column and formats it back', () => {
    const raw = 'inf-st-fkplaner-pon.pdf · s. 2 · Nie udało się przypisać linii · Sala 0.12';
    const item = parseBackendReportMessage(raw, 'warning', 3);

    expect(item).toEqual({
      id: 'warning-3-p2',
      severity: 'warning',
      row: null,
      problem: 'Nie udało się przypisać linii',
      column: 'Sala 0.12',
      raw,
      file: 'inf-st-fkplaner-pon.pdf',
      page: 2,
    });
    expect(formatBackendReportItem(item)).toBe(raw);
  });

  test('formats a pdf warning without a column', () => {
    const item = parseBackendReportMessage('imf.pdf · s. 1 · Nieznany rodzaj zajęć', 'warning', 0);

    expect(item.page).toBe(1);
    expect(item.column).toBeNull();
    expect(formatBackendReportItem(item)).toBe('imf.pdf · s. 1 · Nieznany rodzaj zajęć');
  });

  test('assigns unique ids when multiple errors or warnings share the same row', () => {
    const items = parseBackendReportItems(
      [
        'w. 7 · Brak sali · Kolumna „Sala” jest pusta',
        'w. 7 · Brak grupy · Kolumna „Grupa” jest pusta',
      ],
      'error',
    );

    expect(items).toHaveLength(2);
    expect(items[0].id).not.toBe(items[1].id);
    expect(items.every((item) => item.row === 7)).toBe(true);
  });
});

describe('adaptBackendImportReport and formatBackendSummaryTiles', () => {
  test('adapts clean COMPLETED response with pluralized entry counts and v{planVersion}', () => {
    const singleReport = adaptBackendImportReport(makeBackendResponse({ newCount: 1, planVersion: 1 }));
    expect(singleReport.statusCard.description).toContain('1 wpis zajęć w wersji v1.');

    const fewReport = adaptBackendImportReport(makeBackendResponse({ newCount: 3, planVersion: 2 }));
    expect(fewReport.statusCard.description).toContain('3 wpisy zajęć w wersji v2.');

    const report = adaptBackendImportReport(makeBackendResponse({ newCount: 14, planVersion: 4 }));
    expect(report.outcome).toBe('completed');
    expect(report.planReplaced).toBe(true);
    expect(report.primaryAction).toBe('done');
    expect(report.fixAndReuploadNote).toBeNull();
    expect(report.planVersionLabel).toBe('v4');
    expect(report.tiles).toEqual([
      { value: '14', label: 'poprawnych', tone: 'default' },
      { value: '0', label: 'błędów', tone: 'success' },
      { value: '0', label: 'ostrzeżeń', tone: 'default' },
    ]);
    expect(report.statusCard).toEqual({
      tone: 'success',
      title: 'Plan semestru został zastąpiony',
      description: 'Zapisano 14 wpisów zajęć w wersji v4. Wybory grup studentów zostały zachowane.',
      versionLabel: 'v4',
    });
  });

  test('adapts clean COMPLETED response with warnings into warning tile and warning items', () => {
    const report = adaptBackendImportReport(
      makeBackendResponse({
        newCount: 12,
        planVersion: 5,
        report: {
          warnings: [
            'w. 9 · Brak prowadzącego · Kolumna „Prowadzący” jest pusta',
            'w. 15 · Nieznany rodzaj zajęć, przyjęto wykład · Kolumna „Przedmiot”',
          ],
          errors: [],
        },
      }),
    );

    expect(report.outcome).toBe('completed');
    expect(report.planReplaced).toBe(true);
    expect(report.primaryAction).toBe('done');
    expect(report.tiles).toEqual([
      { value: '12', label: 'poprawnych', tone: 'default' },
      { value: '0', label: 'błędów', tone: 'success' },
      { value: '2', label: 'ostrzeżeń', tone: 'warning' },
    ]);
    expect(report.warnings).toHaveLength(2);
    expect(report.warnings[0].row).toBe(9);
    expect(report.statusCard.tone).toBe('success');
    expect(report.statusCard.description).toContain('w wersji v5');
    expect(report.statusCard.description).toContain('2 do weryfikacji w ostrzeżeniach');
  });

  test('adapts partial-error COMPLETED response as replaced with reupload prompt and error rows', () => {
    const report = adaptBackendImportReport(
      makeBackendResponse({
        status: 'COMPLETED',
        newCount: 10,
        planVersion: 6,
        report: {
          warnings: ['w. 11 · Brak prowadzącego · Kolumna „Prowadzący” jest pusta'],
          errors: ['w. 7 · Brak sali · Kolumna „Sala” jest pusta'],
        },
      }),
    );

    expect(report.outcome).toBe('completed-with-errors');
    expect(report.planReplaced).toBe(true);
    expect(report.primaryAction).toBe('reupload-corrected');
    expect(report.fixAndReuploadNote).toBe(IMPORT_REPORT_COPY.partialFixAndReuploadNote);
    expect(report.tiles).toEqual([
      { value: '10', label: 'poprawnych', tone: 'default' },
      { value: '1', label: 'błędów', tone: 'danger' },
      { value: '1', label: 'ostrzeżeń', tone: 'warning' },
    ]);
    expect(report.errors).toHaveLength(1);
    expect(report.errors[0].row).toBe(7);
    expect(report.statusCard).toEqual({
      tone: 'warning',
      title: 'Plan zaktualizowany z błędami',
      description:
        'Zapisano 10 wpisów zajęć w wersji v6, ale część wierszy została pominięta. Wybory grup studentów zostały zachowane.',
      versionLabel: 'v6',
    });
  });

  test('adapts ERROR response keeping existing plan untouched', () => {
    const report = adaptBackendImportReport(
      makeBackendResponse({
        status: 'ERROR',
        newCount: 0,
        planVersion: 3,
        report: {
          warnings: [],
          errors: ['w. 12 · Niepoprawne godziny zajęć · Kolumna „Godziny” ma błędny zakres'],
        },
      }),
    );

    expect(report.outcome).toBe('error');
    expect(report.planReplaced).toBe(false);
    expect(report.primaryAction).toBe('reupload-corrected');
    expect(report.fixAndReuploadNote).toBe(IMPORT_REPORT_COPY.fixAndReuploadNote);
    expect(report.tiles).toEqual([
      { value: '0', label: 'poprawnych', tone: 'default' },
      { value: '1', label: 'błędów', tone: 'danger' },
      { value: '0', label: 'ostrzeżeń', tone: 'default' },
    ]);
    expect(report.statusCard).toEqual({
      tone: 'danger',
      title: 'Import nie zastąpił obecnego planu',
      description: 'Nie udało się zapisać żadnych zajęć z pliku. Obecny plan (v3) działa bez zmian.',
      versionLabel: 'v3',
    });
  });

  test('marks simulated mock reports as demo-only without confirming a server plan replacement', () => {
    const report = adaptBackendImportReport(
      makeBackendResponse({ fileName: 'imf-ft-1.pdf', newCount: 15, planVersion: 2 }),
      { simulated: true },
    );

    expect(report.simulated).toBe(true);
    expect(report.planReplaced).toBe(false);
    expect(report.planVersionLabel).toBe('TRYB DEMO');
    expect(report.summary).toEqual({ validCount: 15, errorCount: 0, warningCount: 0 });
    expect(report.tiles[0]).toEqual({ value: '15', label: 'poprawnych', tone: 'default' });
    expect(report.statusCard).toEqual({
      tone: 'warning',
      title: 'Symulacja importu — plan nie został zapisany',
      description:
        'Brak skonfigurowanego serwera (EXPO_PUBLIC_API_URL) — wynik ma charakter demonstracyjny (15 wpisów zajęć). Plan semestru nie został zapisany na serwerze.',
      versionLabel: 'TRYB DEMO',
    });
    expect(report.primaryAction).toBe('done');
  });

  test('maps unexpected IN_PROGRESS status safely to non-replacing error outcome', () => {
    const report = adaptBackendImportReport(
      makeBackendResponse({
        status: 'IN_PROGRESS',
        newCount: 0,
        planVersion: 2,
      }),
    );

    expect(report.outcome).toBe('error');
    expect(report.planReplaced).toBe(false);
    expect(formatBackendSummaryTiles({ validCount: 0, errorCount: 0, warningCount: 0 })[1].tone).toBe('success');
  });
});

describe('formatPlanUploadProgress and getPlanImportProgressPresentation', () => {
  test('returns initial indeterminate uploading presentation for null progress', () => {
    expect(getPlanImportProgressPresentation(null)).toEqual({
      phase: 'uploading',
      title: IMPORT_REPORT_COPY.uploadingTitle,
      subtitle: IMPORT_REPORT_COPY.uploadingSubtitle,
      label: IMPORT_REPORT_COPY.startingUploadLabel,
      percent: 0,
      indeterminate: true,
    });
  });

  test('formats uploading phase with computable percent and clamps out-of-range values', () => {
    const presentation = getPlanImportProgressPresentation({
      phase: 'uploading',
      loadedBytes: 512,
      totalBytes: 1024,
      percent: 50,
    });

    expect(presentation).toEqual({
      phase: 'uploading',
      title: IMPORT_REPORT_COPY.uploadingTitle,
      subtitle: IMPORT_REPORT_COPY.uploadingSubtitle,
      label: 'Wysyłanie pliku… 50%',
      percent: 50,
      indeterminate: false,
    });

    expect(
      formatPlanUploadProgress({
        phase: 'uploading',
        loadedBytes: 1200,
        totalBytes: 1000,
        percent: 140,
      }),
    ).toBe('Wysyłanie pliku… 100%');
    expect(
      getPlanImportProgressPresentation({
        phase: 'uploading',
        loadedBytes: 0,
        totalBytes: 1000,
        percent: -10,
      }).percent,
    ).toBe(0);
  });

  test('formats uploading phase without computable total using loaded bytes or plain label', () => {
    expect(
      getPlanImportProgressPresentation({
        phase: 'uploading',
        loadedBytes: 256 * 1024,
        totalBytes: null,
        percent: null,
      }),
    ).toEqual({
      phase: 'uploading',
      title: IMPORT_REPORT_COPY.uploadingTitle,
      subtitle: IMPORT_REPORT_COPY.uploadingSubtitle,
      label: 'Wysyłanie pliku… (256 KB)',
      percent: 0,
      indeterminate: true,
    });

    expect(
      formatPlanUploadProgress({
        phase: 'uploading',
        loadedBytes: 0,
        totalBytes: null,
        percent: null,
      }),
    ).toBe('Wysyłanie pliku…');
  });

  test('switches presentation to server processing phase', () => {
    expect(
      getPlanImportProgressPresentation({
        phase: 'processing',
        loadedBytes: 4096,
        totalBytes: 4096,
        percent: 100,
      }),
    ).toEqual({
      phase: 'processing',
      title: IMPORT_REPORT_COPY.processingTitle,
      subtitle: IMPORT_REPORT_COPY.processingSubtitle,
      label: IMPORT_REPORT_COPY.processingLabel,
      percent: 100,
      indeterminate: true,
    });
  });
});

describe('PLAN_IMPORT_ERROR_COPY and getPlanImportErrorCopy', () => {
  const allErrorCodes: PlanImportError[] = [
    'api-not-configured',
    'cohort-not-configured',
    'invalid-input',
    'unauthorized',
    'forbidden',
    'not-found',
    'file-too-large',
    'invalid-xlsx',
    'invalid-pdf',
    'pdf-no-text-layer',
    'pdf-unknown-layout',
    'pdf-reader-timeout',
    'unavailable',
    'server-error',
    'network-error',
    'aborted',
  ];

  test('explains what is wrong with the file for every PDF reader rejection and keeps the current plan', () => {
    expect(getPlanImportErrorCopy('invalid-pdf').description).toContain('.pdf');
    expect(getPlanImportErrorCopy('pdf-no-text-layer').description).toBe(
      'Ten PDF to skan bez warstwy tekstowej, więc nie da się z niego odczytać zajęć.',
    );
    expect(getPlanImportErrorCopy('pdf-no-text-layer').hint).toContain('Wgraj PDF z tekstem');
    expect(getPlanImportErrorCopy('pdf-unknown-layout').description).toContain('siatka IMF albo karty FK Planer');
    expect(getPlanImportErrorCopy('pdf-reader-timeout').description).toContain('limit czasu');

    for (const code of ['invalid-pdf', 'pdf-no-text-layer', 'pdf-unknown-layout', 'pdf-reader-timeout'] as const) {
      const copy = getPlanImportErrorCopy(code);
      expect(copy.outcomeUncertain).toBe(false);
      expect(copy.hint).toContain('Obecny plan działa bez zmian.');
    }
  });

  test('tells the admin the server is busy reading other pdf files and that nothing was saved', () => {
    const copy = getPlanImportErrorCopy('unavailable');
    expect(copy.description).toBe('Serwer właśnie czyta inne pliki PDF. Spróbuj ponownie za chwilę.');
    expect(copy.retryable).toBe(true);
    expect(copy.outcomeUncertain).toBe(false);
  });

  test('provides non-empty Polish copy for every PlanImportError code', () => {
    expect(Object.keys(PLAN_IMPORT_ERROR_COPY).sort()).toEqual([...allErrorCodes].sort());

    for (const code of allErrorCodes) {
      const copy = getPlanImportErrorCopy(code);
      expect(copy.code).toBe(code);
      expect(copy.title.trim().length).toBeGreaterThan(0);
      expect(copy.description.trim().length).toBeGreaterThan(0);
    }
  });

  test('marks retryable vs non-retryable errors and requiresSignIn accurately', () => {
    const retryableCodes: PlanImportError[] = [
      'network-error',
      'server-error',
      'not-found',
      'aborted',
      'pdf-reader-timeout',
      'unavailable',
    ];
    const nonRetryableCodes: PlanImportError[] = [
      'api-not-configured',
      'cohort-not-configured',
      'invalid-input',
      'unauthorized',
      'forbidden',
      'file-too-large',
      'invalid-xlsx',
      'invalid-pdf',
      'pdf-no-text-layer',
      'pdf-unknown-layout',
    ];

    for (const code of retryableCodes) {
      expect(getPlanImportErrorCopy(code).retryable).toBe(true);
    }
    for (const code of nonRetryableCodes) {
      expect(getPlanImportErrorCopy(code).retryable).toBe(false);
    }
    for (const code of allErrorCodes) {
      expect(getPlanImportErrorCopy(code).requiresSignIn).toBe(code === 'unauthorized');
    }
  });

  test('distinguishes uncertain post-upload outcomes from confirmed pre-import rejections', () => {
    const uncertainCodes: PlanImportError[] = ['server-error', 'network-error', 'aborted'];
    const confirmedPreImportCodes: PlanImportError[] = [
      'api-not-configured',
      'cohort-not-configured',
      'invalid-input',
      'unauthorized',
      'forbidden',
      'not-found',
      'file-too-large',
      'invalid-xlsx',
    ];

    for (const code of uncertainCodes) {
      const copy = getPlanImportErrorCopy(code);
      expect(copy.outcomeUncertain).toBe(true);
      expect(copy.description).not.toContain('bez zmian');
      expect(copy.hint ?? '').not.toContain('bez zmian');
      expect(copy.hint ?? '').toContain('Sprawdź');
    }

    for (const code of confirmedPreImportCodes) {
      expect(getPlanImportErrorCopy(code).outcomeUncertain).toBe(false);
    }

    for (const code of ['not-found', 'file-too-large', 'invalid-xlsx'] as const) {
      const copy = getPlanImportErrorCopy(code);
      expect(`${copy.description} ${copy.hint ?? ''}`).toMatch(/bez zmian|nie został zmieniony/);
    }
  });
});
