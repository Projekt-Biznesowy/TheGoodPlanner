import type { CohortGroups } from '@/services/plan-groups-types';

/**
 * Cohorts and student groups of the plan files in `src/fixtures/plans`, read by `groupsFromOferta`.
 * Kept static so the mock does not parse spreadsheets at run time;
 * `plan-groups-fixtures.test.ts` checks that it still equals what the parser reads from the files.
 */
export const MOCK_PLAN_COHORTS: CohortGroups[] = [
  {
    cohort: { id: 'inf-zima-2026-2027:i-st-sem-1', label: 'Informatyka, I st. sem. 1' },
    groups: [
      { code: 'GL1', kind: 'dean', label: 'GL1', parentCodes: [] },
      { code: 'GL2', kind: 'dean', label: 'GL2', parentCodes: [] },
      { code: 'GL3', kind: 'dean', label: 'GL3', parentCodes: [] },
      { code: 'GL4', kind: 'dean', label: 'GL4', parentCodes: [] },
      { code: 'GL5', kind: 'dean', label: 'GL5', parentCodes: [] },
      { code: 'GL6', kind: 'dean', label: 'GL6', parentCodes: [] },
      { code: 'C1', kind: 'exercise', label: 'C1 (GL1+GL2)', parentCodes: ['GL1', 'GL2'] },
      { code: 'C2', kind: 'exercise', label: 'C2 (GL3+GL4)', parentCodes: ['GL3', 'GL4'] },
      { code: 'C3', kind: 'exercise', label: 'C3 (GL5+GL6)', parentCodes: ['GL5', 'GL6'] },
      { code: 'J1', kind: 'language', label: 'grupa językowa J1 (mieszana)', parentCodes: [] },
      { code: 'J2', kind: 'language', label: 'grupa językowa J2 (mieszana)', parentCodes: [] },
      { code: 'J3', kind: 'language', label: 'grupa językowa J3 (mieszana)', parentCodes: [] },
      { code: 'J4', kind: 'language', label: 'grupa językowa J4 (mieszana)', parentCodes: [] },
      { code: 'J5', kind: 'language', label: 'grupa językowa J5 (mieszana)', parentCodes: [] },
      { code: 'J6', kind: 'language', label: 'grupa językowa J6 (mieszana)', parentCodes: [] },
    ],
  },
  {
    cohort: { id: 'inf-zima-2026-2027:cp-i-st-sem-1', label: 'Informatyka z Cyberpsychologią, CP I st. sem. 1' },
    groups: [
      { code: 'GL1', kind: 'dean', label: 'GL1', parentCodes: [] },
      { code: 'GL2', kind: 'dean', label: 'GL2', parentCodes: [] },
      { code: 'C1', kind: 'exercise', label: 'C1 (GL1+GL2)', parentCodes: ['GL1', 'GL2'] },
      { code: 'J1', kind: 'language', label: 'grupa językowa J1 (mieszana)', parentCodes: [] },
      { code: 'J2', kind: 'language', label: 'grupa językowa J2 (mieszana)', parentCodes: [] },
    ],
  },
  {
    cohort: { id: 'inf-zima-2026-2027:i-st-sem-3', label: 'Informatyka, I st. sem. 3' },
    groups: [
      { code: 'GL1', kind: 'dean', label: 'GL1', parentCodes: [] },
      { code: 'GL2', kind: 'dean', label: 'GL2', parentCodes: [] },
      { code: 'GL3', kind: 'dean', label: 'GL3', parentCodes: [] },
      { code: 'GL4', kind: 'dean', label: 'GL4', parentCodes: [] },
      { code: 'GL5', kind: 'dean', label: 'GL5', parentCodes: [] },
      { code: 'GL6', kind: 'dean', label: 'GL6', parentCodes: [] },
      { code: 'C1', kind: 'exercise', label: 'C1 (GL1+GL2)', parentCodes: ['GL1', 'GL2'] },
      { code: 'C2', kind: 'exercise', label: 'C2 (GL3+GL4)', parentCodes: ['GL3', 'GL4'] },
      { code: 'C3', kind: 'exercise', label: 'C3 (GL5+GL6)', parentCodes: ['GL5', 'GL6'] },
      { code: 'B2', kind: 'language', label: 'poziom B2 · wszystkie grupy (grupa mieszana)', parentCodes: [] },
      { code: 'C1 (GL3+GL2)', kind: 'language', label: 'poziom C1 · GL3 + GL2', parentCodes: ['GL3', 'GL2'] },
      { code: 'C1 (GL4+GL2)', kind: 'language', label: 'poziom C1 · GL4 + GL2', parentCodes: ['GL4', 'GL2'] },
      { code: 'C1 (GL5+GL6)', kind: 'language', label: 'poziom C1 · GL5 + GL6', parentCodes: ['GL5', 'GL6'] },
      { code: 'J5', kind: 'language', label: 'grupa językowa J5 (mieszana)', parentCodes: [] },
    ],
  },
  {
    cohort: { id: 'inf-zima-2026-2027:i-st-sem-5', label: 'Informatyka, I st. sem. 5' },
    groups: [
      { code: 'GL1', kind: 'dean', label: 'GL1', parentCodes: [] },
      { code: 'GL2', kind: 'dean', label: 'GL2', parentCodes: [] },
      { code: 'GL3', kind: 'dean', label: 'GL3', parentCodes: [] },
      { code: 'GL4', kind: 'dean', label: 'GL4', parentCodes: [] },
    ],
  },
  {
    cohort: { id: 'inf-zima-2026-2027:i-st-sem-7', label: 'Informatyka, I st. sem. 7' },
    groups: [
      { code: 'C1', kind: 'exercise', label: 'C1 (GL1+GL2)', parentCodes: ['GL1', 'GL2'] },
      { code: 'C2', kind: 'exercise', label: 'C2 (GL3+GL4)', parentCodes: ['GL3', 'GL4'] },
    ],
  },
  {
    cohort: { id: 'inf-zima-2026-2027:erasmus', label: 'ERASMUS' },
    groups: [
      { code: 'GL1', kind: 'dean', label: 'GL1', parentCodes: [] },
      { code: 'GL2', kind: 'dean', label: 'GL2', parentCodes: [] },
    ],
  },
  {
    cohort: { id: 'inf-zima-2026-2027:ii-st-sem-2-cy', label: 'Informatyka, II st. sem. 2 CY' },
    groups: [
      { code: 'CY_GL1', kind: 'dean', label: 'CY_GL1', parentCodes: [] },
      { code: 'CY_GL2', kind: 'dean', label: 'CY_GL2', parentCodes: [] },
      { code: 'CY_GL3', kind: 'dean', label: 'CY_GL3', parentCodes: [] },
      { code: 'CY_GL4', kind: 'dean', label: 'CY_GL4', parentCodes: [] },
      { code: 'CY_C1', kind: 'exercise', label: 'CY_C1', parentCodes: [] },
      { code: 'CY_C2', kind: 'exercise', label: 'CY_C2', parentCodes: [] },
    ],
  },
  {
    cohort: { id: 'inf-zima-2026-2027:ii-st-sem-2-ds', label: 'Informatyka, II st. sem. 2 DS' },
    groups: [
      { code: 'DS_GL1', kind: 'dean', label: 'DS_GL1', parentCodes: [] },
      { code: 'DS_GL2', kind: 'dean', label: 'DS_GL2', parentCodes: [] },
      { code: 'DS_GL3', kind: 'dean', label: 'DS_GL3', parentCodes: [] },
      { code: 'DS_GL4', kind: 'dean', label: 'DS_GL4', parentCodes: [] },
      { code: 'DS_C1', kind: 'exercise', label: 'DS_C1', parentCodes: [] },
      { code: 'DS_C2', kind: 'exercise', label: 'DS_C2', parentCodes: [] },
    ],
  },
  {
    cohort: { id: 'inf-zima-2026-2027:ii-st-sem-2-sirr', label: 'Informatyka, II st. sem. 2 SIRR' },
    groups: [
      { code: 'SIRR_GL', kind: 'dean', label: 'SIRR_GL', parentCodes: [] },
      { code: 'SIRR_GL1', kind: 'dean', label: 'SIRR_GL1', parentCodes: [] },
      { code: 'SIRR_GL2', kind: 'dean', label: 'SIRR_GL2', parentCodes: [] },
      { code: 'SIRR_C', kind: 'exercise', label: 'SIRR_C', parentCodes: [] },
    ],
  },
  {
    cohort: { id: 'mat-zima-2026-2027:i-st-rok-i', label: 'Matematyka, I st. ROK I' },
    groups: [
      { code: 'grupa 11', kind: 'dean', label: 'grupa 11', parentCodes: [] },
      { code: 'L1', kind: 'lab', label: 'L1', parentCodes: ['grupa 11'] },
      { code: 'L2', kind: 'lab', label: 'L2', parentCodes: ['grupa 11'] },
      { code: '1', kind: 'language', label: '1', parentCodes: [] },
      { code: '2', kind: 'language', label: '2', parentCodes: [] },
    ],
  },
  {
    cohort: { id: 'mat-zima-2026-2027:i-st-rok-ii', label: 'Matematyka, I st. ROK II' },
    groups: [
      { code: 'grupa 21', kind: 'dean', label: 'grupa 21', parentCodes: [] },
    ],
  },
  {
    cohort: { id: 'mat-zima-2026-2027:i-st-rok-iii', label: 'Matematyka, I st. ROK III' },
    groups: [
      { code: 'Mat. F i E 1', kind: 'dean', label: 'Mat. F i E 1', parentCodes: [] },
      { code: '1', kind: 'lab', label: '1', parentCodes: ['Mat. F i E 1'] },
    ],
  },
  {
    cohort: { id: 'mat-zima-2026-2027:ii-st-rok-i', label: 'Matematyka, II st. ROK I' },
    groups: [
      { code: 'Modelowanie Mat', kind: 'dean', label: 'Modelowanie Mat', parentCodes: [] },
    ],
  },
  {
    cohort: { id: 'mat-zima-2026-2027:ii-st-rok-ii', label: 'Matematyka, II st. ROK II' },
    groups: [
      { code: 'Mat Finanse i Ekon.', kind: 'dean', label: 'Mat Finanse i Ekon.', parentCodes: [] },
    ],
  },
  {
    cohort: { id: 'mat-stosowana-2026-2027:i-st-rok-i', label: 'Matematyka Stosowana, I st. ROK I' },
    groups: [
      { code: 'grupa 11 S', kind: 'dean', label: 'grupa 11 S', parentCodes: [] },
      { code: 'L1', kind: 'lab', label: 'L1', parentCodes: ['grupa 11 S'] },
      { code: 'L2', kind: 'lab', label: 'L2', parentCodes: ['grupa 11 S'] },
      { code: 'L3', kind: 'lab', label: 'L3', parentCodes: ['grupa 11 S'] },
      { code: 'L4', kind: 'lab', label: 'L4', parentCodes: ['grupa 11 S'] },
      { code: 'L5', kind: 'lab', label: 'L5', parentCodes: ['grupa 11 S'] },
      { code: 'L6', kind: 'lab', label: 'L6', parentCodes: ['grupa 11 S'] },
      { code: '13 S', kind: 'exercise', label: '13 S', parentCodes: ['grupa 11 S'] },
      { code: 'grupa 12 S', kind: 'exercise', label: 'grupa 12 S', parentCodes: ['grupa 11 S'] },
      { code: '1', kind: 'language', label: '1', parentCodes: [] },
      { code: '2', kind: 'language', label: '2', parentCodes: [] },
      { code: '3', kind: 'language', label: '3', parentCodes: [] },
      { code: '4', kind: 'language', label: '4', parentCodes: [] },
      { code: '5', kind: 'language', label: '5', parentCodes: [] },
    ],
  },
  {
    cohort: { id: 'mat-stosowana-2026-2027:i-st-rok-ii', label: 'Matematyka Stosowana, I st. ROK II' },
    groups: [
      { code: 'grupa 21 S', kind: 'dean', label: 'grupa 21 S', parentCodes: [] },
      { code: '1', kind: 'lab', label: '1', parentCodes: ['grupa 21 S'] },
      { code: '2', kind: 'lab', label: '2', parentCodes: ['grupa 21 S'] },
      { code: '3', kind: 'lab', label: '3', parentCodes: ['grupa 21 S'] },
      { code: '4', kind: 'lab', label: '4', parentCodes: ['grupa 21 S'] },
    ],
  },
  {
    cohort: { id: 'mat-stosowana-2026-2027:i-st-rok-iii', label: 'Matematyka Stosowana, I st. ROK III' },
    groups: [
      { code: '1', kind: 'dean', label: '1', parentCodes: [] },
      { code: '2', kind: 'dean', label: '2', parentCodes: [] },
      { code: '3', kind: 'lab', label: '3', parentCodes: [] },
    ],
  },
  {
    cohort: { id: 'mat-stosowana-2026-2027:i-st-rok-iv', label: 'Matematyka Stosowana, I st. ROK IV' },
    groups: [],
  },
  {
    cohort: { id: 'mat-stosowana-2026-2027:ii-st-rok-i', label: 'Matematyka Stosowana, II st. ROK I' },
    groups: [
      { code: '1', kind: 'dean', label: '1', parentCodes: [] },
      { code: 'AD', kind: 'dean', label: 'AD', parentCodes: [] },
    ],
  },
  {
    cohort: { id: 'mat-stosowana-2026-2027:ii-st-rok-ii', label: 'Matematyka Stosowana, II st. ROK II' },
    groups: [],
  },
];
