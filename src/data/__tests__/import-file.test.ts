import { describe, expect, test } from '@jest/globals';
import * as XLSX from 'xlsx';

import {
  classifyPickedFile,
  convertXlsToXlsxBuffer,
  createStoredPlanRecord,
  formatFileSize,
  MAX_PLAN_FILE_SIZE_BYTES,
  parsePlanFileToJson,
  readPickedFileBytes,
  standardizePlanFileName,
  validatePlanFile,
} from '@/data/import-file';

describe('classifyPickedFile', () => {
  test('accepts .xlsx and .xls regardless of letter case', () => {
    expect(classifyPickedFile('plan_informatyka_zima_2026.xlsx')).toBe('xlsx');
    expect(classifyPickedFile('Plan.XLSX')).toBe('xlsx');
    expect(classifyPickedFile('plan_matematyka.xls')).toBe('xls');
    expect(classifyPickedFile('HARMONOGRAM.XLS')).toBe('xls');
  });

  test('rejects unsupported formats', () => {
    expect(classifyPickedFile('plan.pdf')).toBe('unsupported');
    expect(classifyPickedFile('plan.csv')).toBe('unsupported');
    expect(classifyPickedFile('plan.docx')).toBe('unsupported');
    expect(classifyPickedFile('xlsx')).toBe('unsupported');
  });
});

describe('validatePlanFile', () => {
  test('validates correct XLSX and XLS files within size limit', () => {
    const resXlsx = validatePlanFile('plan.xlsx', 1024 * 500);
    expect(resXlsx.valid).toBe(true);
    expect(resXlsx.kind).toBe('xlsx');
    expect(resXlsx.error).toBeUndefined();

    const resXls = validatePlanFile('plan.xls', 1024 * 200);
    expect(resXls.valid).toBe(true);
    expect(resXls.kind).toBe('xls');
  });

  test('rejects unsupported file formats with descriptive error', () => {
    const res = validatePlanFile('plan.pdf', 1024);
    expect(res.valid).toBe(false);
    expect(res.kind).toBe('unsupported');
    expect(res.error).toContain('Obsługiwane formaty to XLSX oraz XLS');
  });

  test('uses a 10 MB upload limit matching the backend', () => {
    expect(MAX_PLAN_FILE_SIZE_BYTES).toBe(10 * 1024 * 1024);
    const atLimit = validatePlanFile('exact.xlsx', MAX_PLAN_FILE_SIZE_BYTES);
    expect(atLimit.valid).toBe(true);
  });

  test('rejects files exceeding size limit', () => {
    const res = validatePlanFile('huge.xlsx', MAX_PLAN_FILE_SIZE_BYTES + 1);
    expect(res.valid).toBe(false);
    expect(res.error).toContain('przekracza dopuszczalny limit rozmiaru');
    expect(res.error).toContain('10 MB');
  });
});

describe('standardizePlanFileName', () => {
  test('standardizes explicit metadata into format [KIERUNEK]-[ZIMA|LATO]-[ROK]-[ROK+1]', () => {
    const result = standardizePlanFileName('custom.xlsx', {
      fieldOfStudy: 'Matematyka',
      semester: 'ZIMA',
      startYear: 2026,
    });
    expect(result).toBe('MATEMATYKA-ZIMA-2026-2027.xlsx');
  });

  test('standardizes inferred file names from tokens', () => {
    expect(standardizePlanFileName('inf-zima-2026-2027.xlsx')).toBe('INFORMATYKA-ZIMA-2026-2027.xlsx');
    expect(standardizePlanFileName('mat-stosowana-2026-2027.xls')).toBe('MATEMATYKA-STOSOWANA-ZIMA-2026-2027.xls');
  });
});

describe('convertXlsToXlsxBuffer', () => {
  test('converts XLS workbook to XLSX and reduces byte size', () => {
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet([
      ['Przedmiot', 'Prowadzący', 'Sala'],
      ['Matematyka Dyskretna', 'dr Kowalski', 'A-101'],
      ['Algorytmy i Struktury Danych', 'prof. Nowak', 'B-204'],
    ]);
    XLSX.utils.book_append_sheet(wb, ws, 'Plan');
    const xlsBuffer = XLSX.write(wb, { bookType: 'biff8', type: 'array' });

    const conversion = convertXlsToXlsxBuffer(xlsBuffer);
    expect(conversion.convertedSize).toBeGreaterThan(0);
    expect(conversion.buffer).toBeInstanceOf(Uint8Array);

    const reRead = XLSX.read(conversion.buffer, { type: 'array' });
    expect(reRead.SheetNames).toEqual(['Plan']);
  });
});

describe('parsePlanFileToJson', () => {
  test('parses sheet into JSON rows and calculates total rows', () => {
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet([
      ['Dzień', 'Godzina', 'Zajęcia'],
      ['Poniedziałek', '08:00', 'Wykład'],
    ]);
    XLSX.utils.book_append_sheet(wb, ws, 'Tydzień A');
    const buf = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });

    const parsed = parsePlanFileToJson(buf);
    expect(parsed.sheetNames).toEqual(['Tydzień A']);
    expect(parsed.totalRows).toBe(2);
    expect(parsed.sheets['Tydzień A'][0]).toEqual(['Dzień', 'Godzina', 'Zajęcia']);
  });

  test('parses base64 input correctly', () => {
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet([['Dzień', 'Przedmiot']]);
    XLSX.utils.book_append_sheet(wb, ws, 'Arkusz1');
    const b64 = XLSX.write(wb, { bookType: 'xlsx', type: 'base64' });

    const parsed = parsePlanFileToJson(b64);
    expect(parsed.sheetNames).toEqual(['Arkusz1']);
    expect(parsed.totalRows).toBe(1);
  });
});

describe('readPickedFileBytes', () => {
  test('reads arrayBuffer from Web File object', async () => {
    const dummyData = new Uint8Array([1, 2, 3]).buffer;
    const mockFile = {
      arrayBuffer: async () => dummyData,
    } as unknown as File;

    const result = await readPickedFileBytes({ file: mockFile });
    expect(result).not.toBeNull();
    expect(result?.byteLength).toBe(3);
    expect(result?.data).toBe(dummyData);
  });

  test('returns null when asset has no uri or file', async () => {
    const result = await readPickedFileBytes({});
    expect(result).toBeNull();
  });
});

describe('createStoredPlanRecord', () => {
  test('creates a record with unique ID, timestamp and uploader metadata', () => {
    const record = createStoredPlanRecord({
      originalName: 'plan.xlsx',
      standardizedName: 'INFORMATYKA-ZIMA-2026-2027.xlsx',
      format: 'xlsx',
      sizeBytes: 65000,
      semester: 'Zimowy 2026/27',
      uploader: 'admin@pk.edu.pl',
      totalRows: 1284,
    });

    expect(record.id).toMatch(/^plan_\d+_/);
    expect(record.semester).toBe('Zimowy 2026/27');
    expect(record.uploader).toBe('admin@pk.edu.pl');
    expect(record.uploadDate).toBeDefined();
    expect(record.standardizedName).toBe('INFORMATYKA-ZIMA-2026-2027.xlsx');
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

