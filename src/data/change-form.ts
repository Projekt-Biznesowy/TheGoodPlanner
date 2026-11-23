import type { LecturerClass } from '@/data/mock-lecturer';
import type { ChangeKind, ChangeNotice } from '@/data/schedule-changes';

/** Days of the mock week (9–13.11.2026); a moved or extra class can only land in this week. */
export interface DateOption {
  dayId: string;
  /** Shown in the field, e.g. "12.11.2026". */
  label: string;
  /** Used in the summary, e.g. "czwartek 12.11". */
  weekday: string;
  short: string;
}

export const DATE_OPTIONS: DateOption[] = [
  { dayId: 'mon-9', label: '9.11.2026', weekday: 'poniedziałek', short: '9.11' },
  { dayId: 'tue-10', label: '10.11.2026', weekday: 'wtorek', short: '10.11' },
  { dayId: 'wed-11', label: '11.11.2026', weekday: 'środa', short: '11.11' },
  { dayId: 'thu-12', label: '12.11.2026', weekday: 'czwartek', short: '12.11' },
  { dayId: 'fri-13', label: '13.11.2026', weekday: 'piątek', short: '13.11' },
];

/** PK class start times that keep a 90-minute class inside the 8:00–16:00 week grid. */
export const TIME_OPTIONS = ['8:15', '8:30', '10:00', '10:15', '12:00', '12:15', '14:00'];

export const CHANGE_KINDS: { kind: ChangeKind; label: string }[] = [
  { kind: 'room', label: 'Zmiana sali' },
  { kind: 'time', label: 'Godzina lub dzień' },
  { kind: 'cancellation', label: 'Odwołanie' },
  { kind: 'extra', label: 'Zajęcia dodatkowe' },
];

/** The class instance the form starts from (ProwadzacyZmiana: "Tylko 9.11"). */
export const ORIGINAL_DATE = '9.11';

export interface ChangeFormValues {
  kind: ChangeKind;
  scope: 'occurrence' | 'series';
  room: string;
  date: DateOption;
  time: string;
}

/** Summary on the "Plan zaktualizowany" screen, worded as in the prototype. */
export function describeChange(cls: LecturerClass, form: ChangeFormValues): string {
  const series = form.scope === 'series';
  const when = `${form.date.weekday} ${form.date.short}, ${form.time}`;
  switch (form.kind) {
    case 'room':
      return `${cls.summaryName}: sala ${cls.room} → ${form.room} ${series ? 'na całą serię.' : `w poniedziałek ${ORIGINAL_DATE}.`}`;
    case 'time':
      return `${cls.summaryName}: nowy termin ${series ? 'dla całej serii.' : `${when}.`}`;
    case 'cancellation':
      return `${cls.summaryName}: ${series ? 'cała seria odwołana.' : `zajęcia ${ORIGINAL_DATE} odwołane.`}`;
    case 'extra':
      return `${cls.summaryName}: zajęcia dodatkowe w ${when}, s. ${form.room}.`;
  }
}

export function pushNote(cls: LecturerClass): string {
  return `${cls.students} studentów z ${cls.groupLabel} dostanie powiadomienie push. Osoby offline zobaczą zmianę po połączeniu.`;
}

/** The cancellation warning under the form ("Odwołanie"). */
export function cancelNote(cls: LecturerClass, scope: 'occurrence' | 'series'): string {
  return scope === 'series'
    ? `Odwołasz wszystkie przyszłe zajęcia tej serii. Znikną z planu ${cls.students} studentów.`
    : `Zajęcia ${ORIGINAL_DATE} znikną z planu ${cls.students} studentów.`;
}

/** Notice for the demo student's plan, or null when the student is not in this group. */
export function toNotice(cls: LecturerClass, form: ChangeFormValues): ChangeNotice | null {
  if (!cls.studentClassId) {
    return null;
  }
  return {
    classId: cls.studentClassId,
    kind: form.kind,
    scope: form.scope,
    room: form.room,
    dayId: form.date.dayId,
    startTime: form.time,
  };
}
