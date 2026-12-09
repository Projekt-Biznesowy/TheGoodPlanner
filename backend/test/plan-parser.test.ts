import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import * as XLSX from 'xlsx';
import { buildOccurrenceDates } from '../src/imports/import-repo.ts';
import {
  hasValidSpreadsheetSignature,
  inferGroupKind,
  InvalidXlsxError,
  mapRecurrence,
  parsePlanXlsx,
  splitLecturerName,
} from '../src/imports/plan-parser.ts';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const FIXTURES_DIR = path.join(REPO_ROOT, 'src', 'fixtures', 'plans');

function buildXlsxBuffer(rows: unknown[][]): Buffer {
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet(rows);
  XLSX.utils.book_append_sheet(wb, ws, 'Plan');
  return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
}

test('parsePlanXlsx filters the Informatyka fixture to the requested cohort without cross-semester leakage', () => {
  const buffer = fs.readFileSync(path.join(FIXTURES_DIR, 'inf-zima-2026-2027.xlsx'));
  const sem3 = parsePlanXlsx(buffer, {
    cohort: {
      fieldName: 'Informatyka',
      degree: 'FIRST',
      semester: 3,
      specialization: null,
    },
  });

  assert.equal(sem3.format, 'inf');
  assert.equal(sem3.errors.length, 0);
  assert.equal(sem3.entries.length, 66);
  assert.ok(!sem3.entries.some((e) => e.subjectName.includes('Statistical Learning Models')));
  assert.ok(!sem3.entries.some((e) => e.subjectName.includes('Full-Stack Web Development')));
  assert.ok(!sem3.entries.some((e) => e.subjectName.includes('Wprowadzenie do psychologii')));

  assert.ok(!sem3.groups.some((g) => g.code.includes('cały rocznik') || g.code.includes('wskazani uczestnicy')));
  assert.ok(sem3.entries.some((e) => e.groupCode === null && e.groupKind === null));

  const langGroup = sem3.groups.find((g) => g.code.startsWith('grupa językowa'));
  assert.ok(langGroup);
  assert.equal(langGroup.kind, 'LANGUAGE');

  const electiveGroup = sem3.groups.find((g) => g.code.startsWith('grupa obieralna'));
  assert.ok(electiveGroup);
  assert.equal(electiveGroup.kind, 'ELECTIVE');

  const cy = parsePlanXlsx(buffer, {
    cohort: {
      fieldName: 'Informatyka',
      degree: 'SECOND',
      semester: 2,
      specialization: 'CY',
    },
  });

  assert.equal(cy.errors.length, 0);
  assert.equal(cy.entries.length, 56);
  assert.ok(cy.groups.some((g) => g.code === 'CY_GL1' && g.kind === 'DEAN'));
  assert.ok(!cy.groups.some((g) => g.code.startsWith('DS_GL') || g.code.startsWith('SIRR_GL')));
  const combinedSpecCount = cy.entries.filter((e) => e.groupCode === 'CY + DS + SIRR' && e.weekday === 2 && e.startTime === '09:15').length;
  assert.equal(combinedSpecCount, 1);
});

test('parsePlanXlsx parses both Matematyka XLS fixtures without errors and normalizes rooms and PE lecturers', () => {
  const matZimaBuffer = fs.readFileSync(path.join(FIXTURES_DIR, 'mat-zima-2026-2027.xls'));
  const matZima = parsePlanXlsx(matZimaBuffer, {
    cohort: {
      fieldName: 'Matematyka',
      degree: 'FIRST',
      semester: 3,
      specialization: null,
    },
  });

  assert.equal(matZima.format, 'mat');
  assert.equal(matZima.errors.length, 0);
  assert.equal(matZima.entries.length, 13);
  assert.ok(matZima.entries.some((e) => e.classType === 'PE' && e.lecturerDisplayName === null));
  assert.ok(matZima.entries.every((e) => e.roomCode === null || !e.roomCode.startsWith('s. ')));

  const matStosowanaBuffer = fs.readFileSync(path.join(FIXTURES_DIR, 'mat-stosowana-2026-2027.xls'));
  const matStosowanaAll = parsePlanXlsx(matStosowanaBuffer);

  assert.equal(matStosowanaAll.format, 'mat');
  assert.equal(matStosowanaAll.errors.length, 0);
  assert.equal(matStosowanaAll.entries.length, 113);
  assert.equal(matStosowanaAll.warnings.length, 3);
  assert.ok(matStosowanaAll.warnings.every((w) => w.includes('Brak prowadzącego')));

  const matStosowanaSem3 = parsePlanXlsx(matStosowanaBuffer, {
    cohort: {
      fieldName: 'Matematyka Stosowana',
      degree: 'FIRST',
      semester: 3,
      specialization: null,
    },
  });
  assert.equal(matStosowanaSem3.errors.length, 0);
  assert.equal(matStosowanaSem3.entries.length, 30);
});

test('parsePlanXlsx reports per-row errors with row number and problem while keeping valid rows', () => {
  const rows = [
    ['Wydział Informatyki i Matematyki'],
    [],
    ['Dzień', 'Godzina', 'GL1'],
    [
      'PONIEDZIAŁEK',
      '08:15-09:45',
      'Algorytmy — W\nNowak Anna\nGL1\n08:15–09:45 · s. 101\nco tydz.',
    ],
    [
      'PONIEDZIAŁEK',
      '10:00-11:30',
      'Bazy danych — L\nWójcik Marek\nL1\n10:00–11:30\nco tydz.',
    ],
    [
      'WTOREK',
      '12:00-13:30',
      'Sieci — W\nZieliński Piotr\nGL1\nzły czas',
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

test('parsePlanXlsx throws InvalidXlsxError for invalid signatures, empty grids, non-timetables, and cohort mismatches', () => {
  assert.equal(hasValidSpreadsheetSignature(Buffer.from('<html>not xlsx</html>')), false);
  assert.throws(() => parsePlanXlsx(Buffer.alloc(0)), InvalidXlsxError);
  assert.throws(() => parsePlanXlsx(Buffer.from('subject,room\nMath,101')), InvalidXlsxError);
  assert.throws(() => parsePlanXlsx(buildXlsxBuffer([['hello', 'world']])), InvalidXlsxError);
  assert.throws(
    () =>
      parsePlanXlsx(
        buildXlsxBuffer([
          ['Dzień', 'Godzina', 'GL1'],
          ['PONIEDZIAŁEK', '08:15-09:45', ''],
        ]),
      ),
    InvalidXlsxError,
  );

  const matBuffer = fs.readFileSync(path.join(FIXTURES_DIR, 'mat-zima-2026-2027.xls'));
  assert.throws(
    () =>
      parsePlanXlsx(matBuffer, {
        cohort: {
          fieldName: 'Informatyka',
          degree: 'FIRST',
          semester: 3,
          specialization: null,
        },
      }),
    InvalidXlsxError,
  );
});

test('splitLecturerName strips academic titles cleanly and respects INF LastName FirstName order', () => {
  assert.deepEqual(splitLecturerName('dr hab. I. Mykytyuk, prof. PK', 'mat'), {
    firstName: 'I.',
    lastName: 'Mykytyuk',
  });
  assert.deepEqual(splitLecturerName('prof. dr hab. A. Prykarpatski', 'mat'), {
    firstName: 'A.',
    lastName: 'Prykarpatski',
  });
  assert.deepEqual(splitLecturerName('dr inż. B. Burtan- Gwizdała', 'mat'), {
    firstName: 'B.',
    lastName: 'Burtan-Gwizdała',
  });
  assert.deepEqual(splitLecturerName('mgr A.Łyczko', 'mat'), {
    firstName: 'A.',
    lastName: 'Łyczko',
  });
  assert.deepEqual(splitLecturerName('dr B. Strycharz - Szemberg, Prof. PK', 'mat'), {
    firstName: 'B.',
    lastName: 'Strycharz-Szemberg',
  });
  assert.deepEqual(splitLecturerName('Biskup Piotr', 'inf'), {
    firstName: 'Piotr',
    lastName: 'Biskup',
  });
  assert.deepEqual(splitLecturerName('Jasińska-Suwada Anna', 'inf'), {
    firstName: 'Anna',
    lastName: 'Jasińska-Suwada',
  });
  assert.deepEqual(splitLecturerName('dr Anna Nowak', 'inf'), {
    firstName: 'Anna',
    lastName: 'Nowak',
  });
  assert.deepEqual(splitLecturerName('Dec / Dolina (wspólnie)', 'inf'), {
    firstName: '',
    lastName: 'Dec / Dolina (wspólnie)',
  });
});

test('inferGroupKind classifies dean, lab, exercise, language, elective, and other groups accurately', () => {
  assert.equal(inferGroupKind('GL1', 'LAB'), 'DEAN');
  assert.equal(inferGroupKind('CY_GL2', 'LAB'), 'DEAN');
  assert.equal(inferGroupKind('DS_GL1', 'PROJECT'), 'DEAN');
  assert.equal(inferGroupKind('L1', 'LAB'), 'LAB');
  assert.equal(inferGroupKind('C1 (GL1+GL2)', 'EXERCISE'), 'EXERCISE');
  assert.equal(inferGroupKind('CY_C1', 'EXERCISE'), 'EXERCISE');
  assert.equal(inferGroupKind('grupa językowa J1 (mieszana)', 'LECTURE'), 'LANGUAGE');
  assert.equal(inferGroupKind('poziom C1 · GL4 + GL2', 'EXERCISE'), 'LANGUAGE');
  assert.equal(inferGroupKind('grupa obieralna 1', 'LECTURE'), 'ELECTIVE');
  assert.equal(inferGroupKind('wybór W5', 'LECTURE'), 'ELECTIVE');
  assert.equal(inferGroupKind('gr. 2', 'LECTURE'), 'OTHER');
});

test('mapRecurrence and buildOccurrenceDates handle weekly, A/B with exclusions, half-semester, biweekly, and selected dates', () => {
  assert.deepEqual(mapRecurrence('A; bez 07.10', null), { recurrence: 'WEEK_A', note: 'A; bez 07.10' });
  assert.deepEqual(mapRecurrence('B; bez 13.10, 20.10', null), { recurrence: 'WEEK_B', note: 'B; bez 13.10, 20.10' });
  assert.deepEqual(mapRecurrence('bez 06.10', null), { recurrence: 'WEEKLY', note: 'bez 06.10' });
  assert.deepEqual(mapRecurrence('I połowa', null), { recurrence: 'WEEKLY', note: 'I połowa' });
  assert.deepEqual(mapRecurrence('co 2 tygodnie od 5.10', null), { recurrence: 'WEEK_A', note: 'co 2 tygodnie od 5.10' });
  assert.deepEqual(mapRecurrence('05.10.2026', null), { recurrence: 'SELECTED_DATES', note: '05.10.2026' });

  const weeklyWed = buildOccurrenceDates('2026/2027', 3, 3, 'WEEKLY');
  assert.ok(!weeklyWed.includes('2026-11-11'));
  assert.ok(!weeklyWed.includes('2026-12-23'));
  assert.ok(!weeklyWed.includes('2026-12-30'));
  assert.ok(!weeklyWed.includes('2027-01-06'));

  const weekAMon = buildOccurrenceDates('2026/2027', 3, 1, 'WEEK_A', 'A');
  assert.ok(weekAMon.includes('2026-11-09'));

  const weekA = buildOccurrenceDates('2026/2027', 3, 3, 'WEEK_A', 'A');
  const weekB = buildOccurrenceDates('2026/2027', 3, 3, 'WEEK_B', 'B');
  assert.ok(weekA.length > 0 && weekB.length > 0);
  assert.equal(weekA.some((d) => weekB.includes(d)), false);
  assert.ok(weekA.includes('2026-10-14'));
  assert.ok(weekB.includes('2026-10-07'));

  const weekAExcluded = buildOccurrenceDates('2026/2027', 3, 3, 'WEEK_A', 'A; bez 14.10');
  assert.ok(!weekAExcluded.includes('2026-10-14'));

  const weekBExcluded = buildOccurrenceDates('2026/2027', 3, 3, 'WEEK_B', 'B; bez 07.10');
  assert.ok(!weekBExcluded.includes('2026-10-07'));

  const singleSelected = buildOccurrenceDates('2026/2027', 3, 1, 'SELECTED_DATES', '05.10.2026');
  assert.deepEqual(singleSelected, ['2026-10-05']);

  const crossYearSelected = buildOccurrenceDates('2026/2027', 3, 4, 'SELECTED_DATES', '12.11, 19.11, 07.01');
  assert.deepEqual(crossYearSelected, ['2026-11-12', '2026-11-19', '2027-01-07']);

  const unscheduledNote = buildOccurrenceDates('2026/2027', 3, 1, 'SELECTED_DATES', 'termin do ustalenia');
  assert.deepEqual(unscheduledNote, []);

  const firstHalf = buildOccurrenceDates('2026/2027', 3, 2, 'WEEKLY', 'I połowa');
  const secondHalf = buildOccurrenceDates('2026/2027', 3, 2, 'WEEKLY', 'II połowa');
  const fullTue = buildOccurrenceDates('2026/2027', 3, 2, 'WEEKLY');
  assert.equal(firstHalf.length + secondHalf.length, fullTue.length);

  const biweeklyFromOct5 = buildOccurrenceDates('2026/2027', 3, 1, 'WEEK_A', 'co 2 tygodnie od 5.10');
  assert.equal(biweeklyFromOct5[0], '2026-10-05');
  assert.ok(!biweeklyFromOct5.includes('2026-10-12'));
});
