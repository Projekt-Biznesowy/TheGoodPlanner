/// <reference types="node" />
import { describe, expect, test } from '@jest/globals';
import { readFileSync, writeFileSync } from 'fs';
import { join } from 'path';

import { MOCK_PLAN_CLASSES } from '@/data/mock-plan-classes';
import { MOCK_PLAN_COHORTS } from '@/data/mock-plan-groups';
import { classesFromOferta, type PlanFileClass } from '@/data/plan-classes-import';
import { cohortFromOferta } from '@/data/plan-groups-import';
import { parsePlanToStructuredJson } from '@/data/plan-parser';

const PLAN_FILES = ['inf-zima-2026-2027.xlsx', 'mat-zima-2026-2027.xls', 'mat-stosowana-2026-2027.xls'];

function readFromFiles(): Record<string, PlanFileClass[]> {
  const result: Record<string, PlanFileClass[]> = {};
  for (const file of PLAN_FILES) {
    const bytes = new Uint8Array(readFileSync(join(__dirname, '../../fixtures/plans', file)));
    const plan = parsePlanToStructuredJson(bytes, file);
    const fileKey = file.replace(/\.xlsx?$/, '');
    for (const oferta of plan.wydzial.oferty) {
      result[cohortFromOferta(fileKey, oferta).id] = classesFromOferta(oferta);
    }
  }
  return result;
}

/** Source of `mock-plan-classes.ts`, one class per line. */
function mockSource(classes: Record<string, PlanFileClass[]>): string {
  const cohorts = Object.entries(classes).map(
    ([id, rows]) => `  ${JSON.stringify(id)}: [\n${rows.map((row) => `    ${JSON.stringify(row)},`).join('\n')}\n  ],`,
  );
  return [
    "import type { PlanFileClass } from '@/data/plan-classes-import';",
    '',
    '/**',
    ' * Classes of every cohort in the plan files in `src/fixtures/plans`, read by `classesFromOferta`.',
    ' * Generated: `UPDATE_PLAN_MOCK=1 npx jest plan-classes-fixtures` rewrites this file from the plan files;',
    ' * the same test checks that it still equals what the parser reads. Kept static so the app does not parse spreadsheets.',
    ' */',
    'export const MOCK_PLAN_CLASSES: Record<string, PlanFileClass[]> = {',
    ...cohorts,
    '};',
    '',
  ].join('\n');
}

const fromFiles = readFromFiles();
if (process.env.UPDATE_PLAN_MOCK === '1') {
  writeFileSync(join(__dirname, '../mock-plan-classes.ts'), mockSource(fromFiles));
}

describe('plan classes mock data', () => {
  test('equals the classes read from the plan files', () => {
    expect(MOCK_PLAN_CLASSES).toEqual(fromFiles);
  });

  test('every cohort of the group choice has its classes', () => {
    expect(Object.keys(MOCK_PLAN_CLASSES).sort()).toEqual(MOCK_PLAN_COHORTS.map((item) => item.cohort.id).sort());
  });

  test('exact duplicates are dropped: 555 classes in the files, 551 kept', () => {
    expect(Object.values(MOCK_PLAN_CLASSES).flat()).toHaveLength(551);
  });

  test('a class keeps its weekday, cell fields and the week marker as written', () => {
    const [first] = MOCK_PLAN_CLASSES['inf-zima-2026-2027:i-st-sem-1'];
    expect(first).toEqual({
      day: 0,
      subject: 'Wstęp do informatyki',
      lecturer: 'Drygaś Piotr',
      kind: 'W',
      group: 'cały rocznik / wskazani uczestnicy',
      room: null,
      online: true,
      start: '11:00',
      end: '12:30',
      week: 'co tydz.',
      remarks: null,
    });
  });
});
