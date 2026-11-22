import { describe, expect, test } from '@jest/globals';

import { classifyPickedFile, formatFileSize } from '@/data/import-file';

describe('classifyPickedFile', () => {
  test('accepts .xlsx regardless of letter case', () => {
    expect(classifyPickedFile('plan_informatyka_zima_2026.xlsx')).toBe('xlsx');
    expect(classifyPickedFile('Plan.XLSX')).toBe('xlsx');
  });

  test('rejects other formats, including the old .xls', () => {
    expect(classifyPickedFile('plan.pdf')).toBe('unsupported');
    expect(classifyPickedFile('plan.xls')).toBe('unsupported');
    expect(classifyPickedFile('plan.csv')).toBe('unsupported');
    expect(classifyPickedFile('xlsx')).toBe('unsupported');
  });
});

describe('formatFileSize', () => {
  test('shows whole kilobytes with Polish thousand spacing', () => {
    expect(formatFileSize(421888)).toBe('412 KB');
    expect(formatFileSize(1_500_000)).toBe('1 465 KB');
  });

  test('shows a dash when the picker gives no size', () => {
    expect(formatFileSize(undefined)).toBe('—');
  });
});
