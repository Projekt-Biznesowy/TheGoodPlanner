/** Demo academic calendar of the winter semester 2026/27; the data model has no calendar table yet. */

export interface DayOff {
  from: string;
  to: string;
  label: string;
}

export interface SemesterCalendar {
  /** First and last day of classes (ISO dates, inclusive). */
  start: string;
  end: string;
  /** Monday of a week A; weeks alternate A / B from it. */
  weekAMonday: string;
  daysOff: DayOff[];
}

export const WINTER_SEMESTER_2026: SemesterCalendar = {
  start: '2026-10-01',
  end: '2027-01-31',
  weekAMonday: '2026-11-09',
  daysOff: [
    { from: '2026-11-11', to: '2026-11-11', label: 'Święto Niepodległości' },
    { from: '2026-12-23', to: '2027-01-06', label: 'Przerwa świąteczna' },
  ],
};
