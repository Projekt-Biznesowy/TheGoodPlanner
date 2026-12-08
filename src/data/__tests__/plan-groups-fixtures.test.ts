/// <reference types="node" />
import { describe, expect, test } from '@jest/globals';
import { readFileSync } from 'fs';
import { join } from 'path';

import { MOCK_PLAN_COHORTS } from '@/data/mock-plan-groups';
import { cohortFromOferta, groupsFromOferta } from '@/data/plan-groups-import';
import { parsePlanToStructuredJson } from '@/data/plan-parser';

const PLAN_FILES = ['inf-zima-2026-2027.xlsx', 'mat-zima-2026-2027.xls', 'mat-stosowana-2026-2027.xls'];

function readFromFiles() {
  return PLAN_FILES.flatMap((file) => {
    const bytes = new Uint8Array(readFileSync(join(__dirname, '../../fixtures/plans', file)));
    const plan = parsePlanToStructuredJson(bytes, file);
    const fileKey = file.replace(/\.xlsx?$/, '');
    return plan.wydzial.oferty.map((oferta) => ({
      cohort: cohortFromOferta(fileKey, oferta),
      groups: groupsFromOferta(oferta),
    }));
  });
}

describe('plan-groups mock data', () => {
  test('equals the cohorts and groups read from the plan files', () => {
    expect(MOCK_PLAN_COHORTS).toEqual(readFromFiles());
  });

  test('cohort ids and group codes are unique', () => {
    const ids = MOCK_PLAN_COHORTS.map((item) => item.cohort.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const item of MOCK_PLAN_COHORTS) {
      const codes = item.groups.map((group) => group.code);
      expect(new Set(codes).size).toBe(codes.length);
    }
  });

  test('Informatyka sem. 1: six GL dean groups, no lab groups, exercises from GL pairs, six language groups', () => {
    const inf1 = MOCK_PLAN_COHORTS.find((item) => item.cohort.id === 'inf-zima-2026-2027:i-st-sem-1');
    expect(inf1?.cohort.label).toBe('Informatyka, I st. sem. 1');
    expect(inf1?.groups.some((group) => group.kind === 'lab')).toBe(false);
    expect(inf1?.groups.filter((group) => group.kind === 'dean').map((group) => group.code)).toEqual([
      'GL1',
      'GL2',
      'GL3',
      'GL4',
      'GL5',
      'GL6',
    ]);
    expect(inf1?.groups.find((group) => group.code === 'C2')?.parentCodes).toEqual(['GL3', 'GL4']);
    expect(inf1?.groups.filter((group) => group.kind === 'language')).toHaveLength(6);
  });
});
