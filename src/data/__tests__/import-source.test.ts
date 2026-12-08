import { describe, expect, test } from '@jest/globals';

import {
  canAddMorePdfFiles,
  derivePdfSelectionStatus,
  getPdfPickerOptions,
  getPlanImportFormatOption,
  mergePdfSelection,
  pdfLayoutForFormat,
  PLAN_IMPORT_FORMAT_OPTIONS,
  removePdfSelectionAt,
} from '@/data/import-source';

const a = { name: 'pon.pdf', uri: 'file:///pon.pdf', size: 100 };
const b = { name: 'wt.pdf', uri: 'file:///wt.pdf', size: 100 };
const c = { name: 'sr.pdf', uri: 'file:///sr.pdf', size: 100 };

describe('import source', () => {
  test('offers excel, imf grid and fk planer cards with polish titles', () => {
    expect(PLAN_IMPORT_FORMAT_OPTIONS.map((option) => option.title)).toEqual([
      'Plik Excel (XLSX)',
      'PDF – siatka (IMF)',
      'PDF – karty FK Planer',
    ]);
    expect(getPlanImportFormatOption('pdf-cards').description).toContain('7');
  });

  test('maps each format to its pdf layout and xlsx to none', () => {
    expect(pdfLayoutForFormat('xlsx')).toBeNull();
    expect(pdfLayoutForFormat('pdf-grid')).toBe('grid');
    expect(pdfLayoutForFormat('pdf-cards')).toBe('cards');
  });

  test('grid keeps only the last picked file', () => {
    expect(mergePdfSelection([a], [b, c], 'grid')).toEqual([c]);
  });

  test('cards append new files and skip ones already picked', () => {
    expect(mergePdfSelection([a], [a, b], 'cards')).toEqual([a, b]);
  });

  test('cards compare files without a uri by name and size', () => {
    const noUri = { name: 'pon.pdf', size: 100 };
    expect(mergePdfSelection([noUri], [{ ...noUri }], 'cards')).toEqual([noUri]);
  });

  test('picking nothing keeps the current selection', () => {
    expect(mergePdfSelection([a, b], [], 'cards')).toEqual([a, b]);
  });

  test('removes a file by its position', () => {
    expect(removePdfSelectionAt([a, b, c], 1)).toEqual([a, c]);
  });

  test('allows adding more card files only below seven', () => {
    expect(canAddMorePdfFiles([], 'cards')).toBe(false);
    expect(canAddMorePdfFiles([a], 'cards')).toBe(true);
    expect(canAddMorePdfFiles(Array.from({ length: 7 }, () => a), 'cards')).toBe(false);
    expect(canAddMorePdfFiles([a], 'grid')).toBe(false);
  });

  test('derives pick, ready and invalid-file from the selection', () => {
    expect(derivePdfSelectionStatus([], 'cards')).toEqual({ phase: 'pick', error: null });
    expect(derivePdfSelectionStatus([a, b], 'cards')).toEqual({ phase: 'ready', error: null });
    expect(derivePdfSelectionStatus([a, b], 'grid')).toMatchObject({ phase: 'invalid-file' });
    expect(derivePdfSelectionStatus([{ name: 'plan.xlsx', size: 1 }], 'cards')).toMatchObject({
      phase: 'invalid-file',
      fileName: 'plan.xlsx',
    });
  });

  test('restricts the picker to pdf and allows several files only for cards', () => {
    expect(getPdfPickerOptions('grid')).toEqual({ type: 'application/pdf', multiple: false });
    expect(getPdfPickerOptions('cards')).toEqual({ type: 'application/pdf', multiple: true });
  });
});
