import { INITIAL_CHOICE } from '@/data/groups';
import type { AuthUser } from '@/services/auth-types';

export type MockAccount = AuthUser & { password: string };

/**
 * Test accounts for the mock sign-in, one per role. Test values only, never real passwords.
 * The student has no groups yet, so signing in with e-mail and password leads to the group choice.
 */
export const MOCK_ACCOUNTS: MockAccount[] = [
  {
    id: 'u-1',
    role: 'student',
    name: 'Kasia Wiśniewska',
    email: 'kasia.w@student.pk.edu.pl',
    password: 'demo-student-1',
    field: 'Informatyka, I st., rok 2',
    groups: null,
  },
  {
    id: 'u-2',
    role: 'lecturer',
    name: 'dr Anna Nowak',
    email: 'anna.nowak@pk.edu.pl',
    password: 'demo-prowadzaca-1',
    field: 'Katedra Informatyki · 3 grupy',
    groups: null,
  },
  {
    id: 'u-3',
    role: 'admin',
    name: 'Administrator planu',
    email: 'admin.planu@pk.edu.pl',
    password: 'demo-admin-1',
    field: 'Informatyka',
    groups: null,
  },
  {
    id: 'u-4',
    role: 'starosta',
    name: 'Marek Zieliński',
    email: 'marek.z@student.pk.edu.pl',
    password: 'demo-starosta-1',
    field: INITIAL_CHOICE.field,
    groups: { ...INITIAL_CHOICE },
  },
  {
    // GL2 student the admin can make starosta (SCRUM-75); the admin panel suggests this address.
    id: 'u-5',
    role: 'student',
    name: 'Jan Nowak',
    email: 'j.nowak@student.pk.edu.pl',
    password: 'demo-student-2',
    field: INITIAL_CHOICE.field,
    groups: { field: INITIAL_CHOICE.field, deanGroup: 'GL2', lab: 'L5', exercise: 'C3' },
  },
];
