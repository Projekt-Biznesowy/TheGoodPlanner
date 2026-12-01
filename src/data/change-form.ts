import type { LecturerClass } from '@/data/mock-lecturer';
import type { ScheduleDay } from '@/data/mock-schedule';
import type { ChangeKind, ChangeNotice } from '@/data/schedule-changes';
import type { SemesterCalendar } from '@/data/mock-semester';
import { dayOffLabel, weekdayIndex } from '@/data/semester';
import type { ChangeNoticeSubmitError, SubmitChangeNoticeInput } from '@/services/change-notices-types';

/** A day of the live week; a moved or extra class can only land in this week. */
export interface DateOption {
  dayId: string;
  /** Shown in the field, e.g. "12.11.2026". */
  label: string;
  /** Used in the summary, e.g. "czwartek 12.11". */
  weekday: string;
  short: string;
}

const WEEKDAYS = ['poniedziałek', 'wtorek', 'środa', 'czwartek', 'piątek', 'sobota', 'niedziela'];

/** The days of the live week the form offers ("12.11.2026", "czwartek", "12.11"); a day off is marked with its name. */
export function dateOptions(days: ScheduleDay[], calendar: SemesterCalendar): DateOption[] {
  return days.flatMap((day) => {
    if (!day.date) {
      return [];
    }
    const [year, month, dayOfMonth] = day.date.split('-').map(Number);
    const short = `${dayOfMonth}.${month}`;
    const dayOff = dayOffLabel(calendar, day.date);
    const label = dayOff ? `${short}.${year} · ${dayOff}` : `${short}.${year}`;
    return [{ dayId: day.id, label, weekday: WEEKDAYS[weekdayIndex(day.date)], short }];
  });
}

/** PK class start times that keep a 90-minute class inside the 8:00–16:00 week grid. */
export const TIME_OPTIONS = ['8:15', '8:30', '10:00', '10:15', '12:00', '12:15', '14:00'];

export const CHANGE_KINDS: { kind: ChangeKind; label: string }[] = [
  { kind: 'room', label: 'Zmiana sali' },
  { kind: 'time', label: 'Godzina lub dzień' },
  { kind: 'cancellation', label: 'Odwołanie' },
  { kind: 'extra', label: 'Zajęcia dodatkowe' },
];

export interface ChangeFormValues {
  kind: ChangeKind;
  scope: 'occurrence' | 'series';
  room: string;
  date: DateOption;
  time: string;
  /** Short date of the class instance the form starts from (ProwadzacyZmiana: "Tylko 9.11"). */
  original: string;
}

/** Summary on the "Plan zaktualizowany" screen, worded as in the prototype. */
export function describeChange(cls: LecturerClass, form: ChangeFormValues): string {
  const series = form.scope === 'series';
  const when = `${form.date.weekday} ${form.date.short}, ${form.time}`;
  switch (form.kind) {
    case 'room':
      return `${cls.summaryName}: sala ${cls.room} → ${form.room} ${series ? 'na całą serię.' : `w poniedziałek ${form.original}.`}`;
    case 'time':
      return `${cls.summaryName}: nowy termin ${series ? 'dla całej serii.' : `${when}.`}`;
    case 'cancellation':
      return `${cls.summaryName}: ${series ? 'cała seria odwołana.' : `zajęcia ${form.original} odwołane.`}`;
    case 'extra':
      return `${cls.summaryName}: zajęcia dodatkowe w ${when}, s. ${form.room}.`;
  }
}

export function pushNote(cls: LecturerClass): string {
  return `${cls.students} studentów z ${cls.groupLabel} dostanie powiadomienie push. Osoby offline zobaczą zmianę po połączeniu.`;
}

/** The cancellation warning under the form ("Odwołanie"). */
export function cancelNote(cls: LecturerClass, scope: 'occurrence' | 'series', original: string): string {
  return scope === 'series'
    ? `Odwołasz wszystkie przyszłe zajęcia tej serii. Znikną z planu ${cls.students} studentów.`
    : `Zajęcia ${original} znikną z planu ${cls.students} studentów.`;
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

export const CHANGE_FORM_COPY = {
  offlineTitle: 'Jesteś offline',
  offlineMessage: 'Bez internetu zmiana nie trafi do planu studentów. Formularz zostanie zachowany, wyślesz go po połączeniu.',
  offlineButtonLabel: 'Wyślesz po połączeniu z internetem',
  errorTitle: 'Nie udało się zapisać zmiany',
  errorDescription: 'Serwer nie odpowiedział. Plan studentów się nie zmienił i nikt nie dostał powiadomienia. Dane w formularzu zostały, spróbuj ponownie.',
  errorNotAllowedDescription: 'Brak uprawnień do zgłoszenia zmiany dla tych zajęć. Wpisane dane pozostały w formularzu.',
  errorInvalidInputDescription: 'Sprawdź poprawność pól formularza i spróbuj ponownie. Wpisane dane pozostały w formularzu.',
  retryLabel: 'Spróbuj ponownie',
  submitLabel: 'Zapisz zmianę w planie',
  cancelSubmitLabel: 'Odwołaj zajęcia',
  savingLabel: 'Zapisywanie…',
} as const;

export type ChangeFormBanner = 'offline' | 'error' | 'none';
export type ChangeFormButtonVariant = 'primary' | 'danger';

export interface ChangeFormSubmissionInput {
  kind: ChangeKind;
  isOffline: boolean;
  saving: boolean;
  submitError?: ChangeNoticeSubmitError | null;
}

export interface ChangeFormSubmissionState {
  banner: ChangeFormBanner;
  buttonLabel: string;
  buttonVariant: ChangeFormButtonVariant;
  buttonDisabled: boolean;
  buttonLoading: boolean;
  canSubmit: boolean;
  errorRetrying: boolean;
}

/** Polish banner description for a failed change-notice submission. */
export function sendErrorMessage(error?: ChangeNoticeSubmitError | null): string {
  switch (error) {
    case 'not-allowed':
      return CHANGE_FORM_COPY.errorNotAllowedDescription;
    case 'invalid-input':
      return CHANGE_FORM_COPY.errorInvalidInputDescription;
    case 'unavailable':
    case null:
    case undefined:
      return CHANGE_FORM_COPY.errorDescription;
  }
}

/** Builds the change-notice submission payload from current form values and optional comment. */
export function toSubmitInput(
  cls: LecturerClass,
  form: ChangeFormValues,
  comment?: string,
): SubmitChangeNoticeInput {
  const input: SubmitChangeNoticeInput = {
    classId: cls.id,
    kind: form.kind,
    scope: form.scope,
  };

  if (form.kind === 'room' || form.kind === 'extra') {
    const trimmedRoom = form.room.trim();
    if (trimmedRoom) {
      input.room = trimmedRoom;
    }
  }

  if (form.kind === 'time' || form.kind === 'extra') {
    input.dayId = form.date.dayId;
    input.startTime = form.time;
  }

  const trimmedComment = comment?.trim();
  if (trimmedComment) {
    input.comment = trimmedComment;
  }

  return input;
}

/** Resolves banner visibility and submit-button state from connectivity, saving, and error flags. */
export function resolveChangeFormState({
  kind,
  isOffline,
  saving,
  submitError = null,
}: ChangeFormSubmissionInput): ChangeFormSubmissionState {
  const buttonVariant: ChangeFormButtonVariant = kind === 'cancellation' ? 'danger' : 'primary';

  if (isOffline) {
    return {
      banner: 'offline',
      buttonLabel: CHANGE_FORM_COPY.offlineButtonLabel,
      buttonVariant,
      buttonDisabled: true,
      buttonLoading: false,
      canSubmit: false,
      errorRetrying: false,
    };
  }

  const banner: ChangeFormBanner = submitError ? 'error' : 'none';
  const idleLabel =
    kind === 'cancellation' ? CHANGE_FORM_COPY.cancelSubmitLabel : CHANGE_FORM_COPY.submitLabel;

  return {
    banner,
    buttonLabel: saving ? CHANGE_FORM_COPY.savingLabel : idleLabel,
    buttonVariant,
    buttonDisabled: false,
    buttonLoading: saving,
    canSubmit: !saving,
    errorRetrying: banner === 'error' && saving,
  };
}
