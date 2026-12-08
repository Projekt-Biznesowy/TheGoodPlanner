import type { ClassKindAll } from '@/constants/theme';

export type ClassKind = ClassKindAll;

/** Kind of change a lecturer submitted (ProwadzacyZmiana: "Rodzaj zmiany"). */
export type ChangeKind = 'room' | 'time' | 'cancellation' | 'extra';

export type PlanTabId = 'main' | 'labs';

export interface PlanTab {
  id: PlanTabId;
  label: string;
}

/** How often a class series meets (`class_series.recurrence` in the data model): every week, or week A / B only. */
export type ClassRecurrence = 'weekly' | 'weekA' | 'weekB';

/** Date rules of a class from the plan file, on top of its week A / B (ISO dates, inclusive). */
export interface DateRule {
  /** Meets only on these dates. */
  only?: string[];
  /** Does not meet on these dates. */
  except?: string[];
  from?: string;
  until?: string;
  /** Meets in the week of this date and then every second week. */
  everyOtherWeekFrom?: string;
}

export interface ScheduleClassItem {
  id: string;
  startTime: string;
  endTime: string;
  kind: ClassKind;
  title: string;
  room: string;
  lecturer: string;
  changeNotice?: string;
  /** Set when a lecturer's change notice touched this class. */
  changeKind?: ChangeKind;
  /** Cancelled classes stay in the plan, crossed out. */
  cancelled?: boolean;
  /** True for online classes taught remotely (e.g. via Microsoft Teams). */
  remote?: boolean;
  /** Optional saved Microsoft Teams meeting URL. */
  teamsUrl?: string;
  /** Week A / B classes; every week when missing. */
  recurrence?: ClassRecurrence;
  /** Date rules from the plan file ("bez 06.10", "12.11, 19.11", "I połowa"); none in the demo plan. */
  dates?: DateRule;
  /** Short note for the card, e.g. the plan's "co 2 tygodnie" or "osoby zapisane". */
  note?: string;
  /** Set on classes added from the plan browser, e.g. "GL2 · L5". */
  groupLabel?: string;
}

export interface ScheduleDay {
  id: string;
  /** ISO date of the day in the shown week, e.g. 2026-11-09. */
  date?: string;
  shortLabel: string;
  dayNumber: string;
  fullDateLabel: string;
  hasNoticeDot?: boolean;
  classes: ScheduleClassItem[];
}

export const PLAN_TABS: PlanTab[] = [
  { id: 'main', label: 'Główny' },
  { id: 'labs', label: 'Tylko laby' },
];

export const USER_GROUPS_LABEL = 'Z Twoich grup: GL1 · lab L3';

/** Template of the student's week (dated 9–13.11.2026): the live week and the series for every other week. */
export const SCHEDULE_DAYS: ScheduleDay[] = [
  {
    id: 'mon-9',
    date: '2026-11-09',
    shortLabel: 'Pn',
    dayNumber: '9',
    fullDateLabel: 'Poniedziałek, 9 listopada',
    classes: [
      {
        id: 'mon-1',
        startTime: '8:30',
        endTime: '10:00',
        kind: 'lecture',
        title: 'Systemy operacyjne',
        room: 'aula A-1',
        lecturer: 'dr hab. Marek Wójcik',
      },
      {
        id: 'mon-2',
        startTime: '10:15',
        endTime: '11:45',
        kind: 'lab',
        title: 'Bazy danych',
        room: 's. 2.14',
        lecturer: 'dr Anna Nowak',
        changeNotice: 'Sala zmieniona: 1.05 → 2.14',
        changeKind: 'room',
      },
      {
        id: 'mon-3',
        startTime: '12:15',
        endTime: '13:45',
        kind: 'exercise',
        title: 'Sieci komputerowe',
        room: 's. 3.05',
        lecturer: 'mgr Piotr Zieliński',
      },
      {
        id: 'mon-4',
        startTime: '14:00',
        endTime: '15:30',
        kind: 'lecture',
        title: 'Hurtownie danych',
        room: 'Zdalnie',
        lecturer: 'dr Anna Nowak',
        remote: true,
      },
    ],
  },
  {
    id: 'tue-10',
    date: '2026-11-10',
    shortLabel: 'Wt',
    dayNumber: '10',
    fullDateLabel: 'Wtorek, 10 listopada',
    hasNoticeDot: true,
    classes: [
      {
        id: 'tue-1',
        startTime: '8:15',
        endTime: '9:45',
        kind: 'lecture',
        title: 'Algorytmy i struktury danych',
        room: 'aula A-2',
        lecturer: 'prof. dr hab. Jan Kamiński',
      },
      {
        id: 'tue-2',
        startTime: '10:00',
        endTime: '11:30',
        kind: 'lab',
        title: 'Programowanie aplikacji mobilnych',
        room: 's. 1.12',
        lecturer: 'mgr inż. Katarzyna Wiśniewska',
        changeNotice: 'Zmiana godziny: 10:15 → 10:00',
        changeKind: 'time',
      },
      {
        id: 'tue-3',
        startTime: '12:00',
        endTime: '13:30',
        kind: 'exercise',
        title: 'Matematyka dyskretna',
        room: 's. 4.02',
        lecturer: 'dr Michał Lewandowski',
      },
    ],
  },
  {
    id: 'wed-11',
    date: '2026-11-11',
    shortLabel: 'Śr',
    dayNumber: '11',
    fullDateLabel: 'Środa, 11 listopada',
    classes: [
      {
        id: 'wed-1',
        startTime: '9:00',
        endTime: '10:30',
        kind: 'lecture',
        title: 'Bazy danych',
        room: 'aula A-1',
        lecturer: 'dr Anna Nowak',
      },
      {
        id: 'wed-2',
        startTime: '10:45',
        endTime: '12:15',
        kind: 'lab',
        title: 'Systemy operacyjne',
        room: 's. 2.11',
        lecturer: 'dr hab. Marek Wójcik',
      },
      {
        id: 'wed-3',
        startTime: '12:30',
        endTime: '14:00',
        kind: 'lab',
        title: 'Inżynieria oprogramowania',
        room: 's. 2.08',
        lecturer: 'dr inż. Tomasz Kowalczyk',
      },
    ],
  },
  {
    id: 'thu-12',
    date: '2026-11-12',
    shortLabel: 'Cz',
    dayNumber: '12',
    fullDateLabel: 'Czwartek, 12 listopada',
    hasNoticeDot: true,
    classes: [
      {
        id: 'thu-1',
        startTime: '10:15',
        endTime: '11:45',
        kind: 'lab',
        title: 'Sieci komputerowe',
        room: 's. 3.09',
        lecturer: 'mgr Piotr Zieliński',
        changeNotice: 'Sala zmieniona: 3.05 → 3.09',
        changeKind: 'room',
      },
      {
        id: 'thu-2',
        startTime: '12:15',
        endTime: '13:45',
        kind: 'lecture',
        title: 'Inżynieria oprogramowania',
        room: 'aula B-1',
        lecturer: 'dr inż. Tomasz Kowalczyk',
      },
    ],
  },
  {
    id: 'fri-13',
    date: '2026-11-13',
    shortLabel: 'Pt',
    dayNumber: '13',
    fullDateLabel: 'Piątek, 13 listopada',
    classes: [
      {
        id: 'fri-1',
        startTime: '8:30',
        endTime: '10:00',
        kind: 'exercise',
        title: 'Algorytmy i struktury danych',
        room: 's. 1.04',
        lecturer: 'mgr Paweł Dąbrowski',
      },
      {
        id: 'fri-2',
        startTime: '10:15',
        endTime: '11:45',
        kind: 'lab',
        title: 'Projekt zespołowy',
        recurrence: 'weekA',
        room: 's. 2.14',
        lecturer: 'dr Anna Nowak',
      },
    ],
  },
];
