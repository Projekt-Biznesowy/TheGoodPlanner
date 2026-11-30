import { FIELDS, type GroupChoice } from '@/data/groups';
import { MOCK_ACCOUNTS } from '@/data/mock-accounts';
import type { GroupChangeRequest, GroupInfo, GroupMember } from '@/services/group-changes-types';

/** Demo data for the group-changes mock (StudentGrupy.dc.html, StarostaGrupa.dc.html, AdminPanel.dc.html). */

export const SEMESTER_LABEL = 'sem. zimowy';
export const LAB_CAPACITY = 16;
export const EXERCISE_CAPACITY = 32;

/** Every demo student attends the same lectorate; it cannot be changed through the starosta. */
export const LANGUAGE_GROUP: GroupInfo = {
  code: 'B2',
  kind: 'language',
  name: 'Język angielski B2 · gr. 4',
  parentCode: null,
  size: 18,
  capacity: null,
};

const demoStarosta = MOCK_ACCOUNTS.find((account) => account.role === 'starosta');

/** Starosta per dean group; groups missing here have none yet (as GL2 in the admin panel). */
export const STAROSTA_NAMES: Record<string, string> = {
  ...(demoStarosta ? { GL1: demoStarosta.name } : {}),
  GL3: 'Kuba Wrona',
};

const GL1_SIZES: Record<string, number> = {
  GL1: 62,
  L1: 16,
  L2: 15,
  L3: 16,
  L4: 15,
  C1: 31,
  C2: 31,
};

/** Starting size of a group before any move. */
export function baseGroupSize(deanGroup: string, code: string): number {
  if (deanGroup === 'GL1' && GL1_SIZES[code] !== undefined) {
    return GL1_SIZES[code];
  }
  if (code === deanGroup) {
    return 60;
  }
  return code.startsWith('L') ? 15 : 30;
}

const field = FIELDS[0];
const gl1 = (lab: string, exercise: string): GroupChoice => ({ field, deanGroup: 'GL1', lab, exercise });

export const SEED_MEMBERS: GroupMember[] = [
  { id: 's-1', name: 'Adam Kowal', choice: gl1('L1', 'C1') },
  { id: 's-2', name: 'Zuzanna Pietrzak', choice: gl1('L1', 'C1') },
  { id: 's-3', name: 'Michał Wróbel', choice: gl1('L1', 'C2') },
  { id: 's-4', name: 'Natalia Bielecka', choice: gl1('L2', 'C1') },
  { id: 's-5', name: 'Igor Sowa', choice: gl1('L2', 'C2') },
  { id: 'u-1', name: 'Kasia Wiśniewska', choice: gl1('L3', 'C2') },
  { id: 's-6', name: 'Tomek Zając', choice: gl1('L3', 'C2') },
  { id: 's-7', name: 'Julia Mazur', choice: gl1('L3', 'C1') },
  { id: 's-8', name: 'Paweł Nowicki', choice: gl1('L3', 'C2') },
  { id: 'u-4', name: 'Marek Zieliński', choice: gl1('L3', 'C2') },
  { id: 's-9', name: 'Ewa Kruk', choice: gl1('L4', 'C1') },
  { id: 's-10', name: 'Filip Dudek', choice: gl1('L4', 'C2') },
  { id: 's-11', name: 'Marta Lis', choice: gl1('L4', 'C1') },
];

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

/** Requests relative to the day the app runs, so the labels look like the prototype on any day. */
export function buildSeedRequests(now: Date): GroupChangeRequest[] {
  const at = (msAgo: number) => new Date(now.getTime() - msAgo).toISOString();
  return [
    {
      id: 'r-1',
      studentId: 'u-1',
      studentName: 'Kasia Wiśniewska',
      deanGroup: 'GL1',
      kind: 'exercise',
      fromGroup: 'C2',
      toGroup: 'C1',
      reason: null,
      status: 'rejected',
      createdAt: at(44 * DAY),
      decidedBy: 'u-4',
      decidedAt: at(42 * DAY),
    },
    {
      id: 'r-2',
      studentId: 's-6',
      studentName: 'Tomek Zając',
      deanGroup: 'GL1',
      kind: 'exercise',
      fromGroup: 'C2',
      toGroup: 'C1',
      reason: null,
      status: 'pending',
      createdAt: at(DAY),
      decidedBy: null,
      decidedAt: null,
    },
    {
      id: 'r-3',
      studentId: 's-4',
      studentName: 'Natalia Bielecka',
      deanGroup: 'GL1',
      kind: 'lab',
      fromGroup: 'L2',
      toGroup: 'L3',
      reason: 'Laby L3 są zaraz po moich ćwiczeniach.',
      status: 'pending',
      createdAt: at(2 * HOUR),
      decidedBy: null,
      decidedAt: null,
    },
  ];
}
