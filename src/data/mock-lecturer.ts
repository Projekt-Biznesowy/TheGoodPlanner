import type { ClassKind, ScheduleDay } from '@/data/mock-schedule';

/** Classes the demo lecturer can report a change for ("Zgłoś zmianę" · Zajęcia). */
export interface LecturerClass {
  id: string;
  label: string;
  /** Matching class in the demo student's plan, or null when the student is not in that group. */
  studentClassId: string | null;
  /** Name used in the "Plan zaktualizowany" summary. */
  summaryName: string;
  /** Current room, as shown in the summary ("2.14"). */
  room: string;
  /** Students who get the push notification, and how the group is named in that sentence. */
  students: number;
  groupLabel: string;
}

export const LECTURER_CLASSES: LecturerClass[] = [
  {
    id: 'lect-gl1-l3',
    label: 'Bazy danych LAB · pn 10:15 · GL1 L3',
    studentClassId: 'mon-2',
    summaryName: 'Bazy danych LAB, GL1 L3',
    room: '2.14',
    students: 16,
    groupLabel: 'L3',
  },
  {
    id: 'lect-gl7',
    label: 'Bazy danych LAB · pn 12:15 · GL7',
    studentClassId: null,
    summaryName: 'Bazy danych LAB, GL7',
    room: '2.14',
    students: 20,
    groupLabel: 'GL7',
  },
  {
    id: 'lect-hd',
    label: 'Hurtownie danych WYK · pn 14:00',
    studentClassId: 'mon-4',
    summaryName: 'Hurtownie danych WYK',
    room: 'zdalnie',
    students: 64,
    groupLabel: 'roku 3',
  },
];

/** Header of the lecturer's plan: the Monday of the live week, whose classes the demo shows. */
export function lecturerHeader(days: ScheduleDay[]): string {
  return `${days[0].fullDateLabel} · dr Anna Nowak`;
}

/** The current class card on the lecturer's plan (ProwadzacyPlan · TERAZ). */
export const LECTURER_NOW = {
  time: 'TERAZ · 10:15–11:45',
  kind: 'lab' as ClassKind,
  title: 'Bazy danych · GL1 · L3',
  details: 's. 2.14 (zmieniona z 1.05) · 16 osób',
  status: 'Zmiana sali jest w planie 16 studentów. Powiadomienie push wysłane o 8:02.',
};

export interface LecturerPlanItem {
  id: string;
  /** Matching class in the shared schedule (`mock-schedule`), or null when outside the student's plan. */
  studentClassId: string | null;
  from: string;
  to: string;
  kind: ClassKind;
  title: string;
  description: string;
  teams?: boolean;
}

export const LECTURER_LATER: LecturerPlanItem[] = [
  {
    id: 'later-gl7',
    studentClassId: null,
    from: '12:15',
    to: '13:45',
    kind: 'lab',
    title: 'Bazy danych · GL7',
    description: 's. 2.14 · Teleinformatyka, rok 2 · 20 osób',
  },
  {
    id: 'later-hd',
    studentClassId: 'mon-4',
    from: '14:00',
    to: '15:30',
    kind: 'lecture',
    title: 'Hurtownie danych',
    description: 'Zdalnie · Informatyka, rok 3 · 64 osoby',
    teams: true,
  },
];
