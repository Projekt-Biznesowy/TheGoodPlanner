import type { RoleAssignment } from '@/data/role-assignments';

/** Demo data of the starosta assignments (AdminPanel.dc.html, SCRUM-75). */

/** Dean groups in the admin panel, with the line under the starosta's name. */
export const DEAN_GROUPS: { code: string; info: string }[] = [
  { code: 'GL1', info: 'Informatyka, rok 2 · 62 osoby' },
  { code: 'GL2', info: 'Informatyka, rok 2 · 60 osób' },
  { code: 'GL3', info: 'Informatyka, rok 2 · 58 osób' },
  { code: 'GL7', info: 'Teleinformatyka, rok 2 · 20 osób' },
];

/** Starostowie of other groups have no demo accounts; only their names and e-mails exist. */
export const EXTERNAL_PEOPLE: Record<string, { name: string; email: string }> = {
  'x-kuba': { name: 'Kuba Wrona', email: 'kuba.wrona@student.pk.edu.pl' },
  'x-bartek': { name: 'Bartek Lis', email: 'bartek.lis@student.pk.edu.pl' },
};

export const SEED_ASSIGNMENTS: RoleAssignment[] = [
  { userId: 'u-4', role: 'starosta', scope: 'GL1', assignedBy: null, active: true },
  { userId: 'x-kuba', role: 'starosta', scope: 'GL3', assignedBy: null, active: true },
  { userId: 'x-bartek', role: 'starosta', scope: 'GL7', assignedBy: null, active: true },
];
