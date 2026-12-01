import { describe, expect, test } from '@jest/globals';

import {
  buildImportReport,
  buildProgressSteps,
  canReplaceSemesterPlan,
  formatImportProgress,
  formatImportRowError,
  formatSummaryTiles,
  IMPORT_REPORT_COPY,
  resolveImportResultActions,
} from '@/data/import-report';
import type { StructuredPlan } from '@/data/plan-parser';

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

describe('buildImportReport', () => {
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
