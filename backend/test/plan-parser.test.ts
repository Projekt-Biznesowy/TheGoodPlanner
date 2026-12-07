import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import * as XLSX from 'xlsx';
import { buildOccurrenceDates } from '../src/imports/import-repo.ts';
import { InvalidXlsxError, parsePlanXlsx } from '../src/imports/plan-parser.ts';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const FIXTURES_DIR = path.join(REPO_ROOT, 'src', 'fixtures', 'plans');

function buildXlsxBuffer(rows: unknown[][]): Buffer {
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet(rows);
  XLSX.utils.book_append_sheet(wb, ws, 'Plan');
  return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
}

test('parsePlanXlsx parses the real Informatyka XLSX fixture into entries, groups and subjects', () => {
  const buffer = fs.readFileSync(path.join(FIXTURES_DIR, 'inf-zima-2026-2027.xlsx'));
  const result = parsePlanXlsx(buffer);

  assert.equal(result.format, 'inf');
  assert.equal(result.errors.length, 0);
  assert.ok(result.entries.length > 50);
  assert.ok(result.groups.length > 0);
  assert.ok(result.entries.some((e) => e.deliveryMode === 'IN_PERSON' && e.roomCode !== null));
  assert.ok(result.entries.some((e) => e.lecturerDisplayName.length > 0));
});

test('parsePlanXlsx parses both real Matematyka XLS fixtures in MAT format', () => {
  for (const fileName of ['mat-zima-2026-2027.xls', 'mat-stosowana-2026-2027.xls']) {
    const buffer = fs.readFileSync(path.join(FIXTURES_DIR, fileName));
    const result = parsePlanXlsx(buffer);

    assert.equal(result.format, 'mat', fileName);
    assert.ok(result.entries.length > 20, fileName);
    assert.ok(result.groups.length > 0, fileName);
  }
});

test('parsePlanXlsx reports per-row errors with row number and problem while keeping valid rows', () => {
  const rows = [
    ['Wydział Informatyki i Matematyki'],
    [],
    ['Dzień', 'Godzina', 'GL1'],
    [
      'PONIEDZIAŁEK',
      '08:15-09:45',
      'Algorytmy — W\ndr Anna Nowak\nGL1\n08:15–09:45 · s. 101\nco tydz.',
    ],
    [
      'PONIEDZIAŁEK',
      '10:00-11:30',
      'Bazy danych — L\ndr Marek Wójcik\nL1\n10:00–11:30\nco tydz.',
    ],
    [
      'WTOREK',
      '12:00-13:30',
      'Sieci — W\nmgr Piotr Zieliński\nGL1\nzły czas',
    ],
  ];

  const result = parsePlanXlsx(buildXlsxBuffer(rows));

  assert.equal(result.format, 'inf');
  assert.equal(result.entries.length, 1);
  assert.equal(result.entries[0].subjectName, 'Algorytmy');
  assert.equal(result.errors.length, 2);
  assert.match(result.errors[0], /^w\. 5 · Brak sali/);
  assert.match(result.errors[1], /^w\. 6 · Niepoprawne godziny zajęć/);
});

test('parsePlanXlsx throws InvalidXlsxError for non-timetable or empty input', () => {
  assert.throws(() => parsePlanXlsx(Buffer.alloc(0)), InvalidXlsxError);
  assert.throws(() => parsePlanXlsx(buildXlsxBuffer([['hello', 'world']])), InvalidXlsxError);
});

test('buildOccurrenceDates generates 15 weekly dates and alternates for WEEK_A and WEEK_B', () => {
  const weekly = buildOccurrenceDates('2026/2027', 3, 1, 'WEEKLY');
  const weekA = buildOccurrenceDates('2026/2027', 3, 1, 'WEEK_A');
  const weekB = buildOccurrenceDates('2026/2027', 3, 1, 'WEEK_B');

  assert.equal(weekly.length, 15);
  assert.equal(weekA.length, 8);
  assert.equal(weekB.length, 7);
  assert.equal(weekA[0], weekly[0]);
  assert.equal(weekB[0], weekly[1]);
});
