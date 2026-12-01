import { describe, expect, test } from '@jest/globals';

import {
  cancelNote,
  CHANGE_FORM_COPY,
  dateOptions,
  describeChange,
  pushNote,
  resolveChangeFormState,
  sendErrorMessage,
  toNotice,
  toSubmitInput,
} from '@/data/change-form';
import { LECTURER_CLASSES, lecturerHeader } from '@/data/mock-lecturer';
import { SCHEDULE_DAYS } from '@/data/mock-schedule';
import { WINTER_SEMESTER_2026 } from '@/data/mock-semester';
import { datedWeek } from '@/data/plan-week';

const gl1 = LECTURER_CLASSES[0];
const gl7 = LECTURER_CLASSES[1];
const thursday = dateOptions(SCHEDULE_DAYS, WINTER_SEMESTER_2026).find((d) => d.dayId === 'thu-12')!;

describe('describeChange', () => {
  test('room change for one date uses the prototype copy', () => {
    expect(describeChange(gl1, { kind: 'room', scope: 'occurrence', room: '3.12', date: thursday, time: '12:15', original: '9.11' })).toBe(
      'Bazy danych LAB, GL1 L3: sala 2.14 → 3.12 w poniedziałek 9.11.',
    );
  });

  test('room change for the whole series', () => {
    expect(describeChange(gl1, { kind: 'room', scope: 'series', room: '3.12', date: thursday, time: '12:15', original: '9.11' })).toBe(
      'Bazy danych LAB, GL1 L3: sala 2.14 → 3.12 na całą serię.',
    );
  });

  test('new date names the weekday, date and time', () => {
    expect(describeChange(gl1, { kind: 'time', scope: 'occurrence', room: '3.12', date: thursday, time: '12:15', original: '9.11' })).toBe(
      'Bazy danych LAB, GL1 L3: nowy termin czwartek 12.11, 12:15.',
    );
  });

  test('cancellation for one date and for the series', () => {
    const base = { room: '3.12', date: thursday, time: '12:15', original: '9.11' };
    expect(describeChange(gl1, { ...base, kind: 'cancellation', scope: 'occurrence' })).toBe(
      'Bazy danych LAB, GL1 L3: zajęcia 9.11 odwołane.',
    );
    expect(describeChange(gl1, { ...base, kind: 'cancellation', scope: 'series' })).toBe(
      'Bazy danych LAB, GL1 L3: cała seria odwołana.',
    );
  });

  test('extra class names the date, time and room', () => {
    expect(describeChange(gl1, { kind: 'extra', scope: 'occurrence', room: '3.12', date: thursday, time: '12:15', original: '9.11' })).toBe(
      'Bazy danych LAB, GL1 L3: zajęcia dodatkowe w czwartek 12.11, 12:15, s. 3.12.',
    );
  });
});

describe('pushNote', () => {
  test('counts the students of the chosen group', () => {
    expect(pushNote(gl1)).toBe(
      '16 studentów z L3 dostanie powiadomienie push. Osoby offline zobaczą zmianę po połączeniu.',
    );
    expect(pushNote(gl7)).toBe(
      '20 studentów z GL7 dostanie powiadomienie push. Osoby offline zobaczą zmianę po połączeniu.',
    );
  });
});

describe('toNotice', () => {
  test('maps the form to a notice for the student plan', () => {
    expect(toNotice(gl1, { kind: 'time', scope: 'occurrence', room: '3.12', date: thursday, time: '12:15', original: '9.11' })).toEqual({
      classId: 'mon-2',
      kind: 'time',
      scope: 'occurrence',
      room: '3.12',
      dayId: 'thu-12',
      startTime: '12:15',
    });
  });

  test('returns null for a group the demo student is not in', () => {
    expect(toNotice(gl7, { kind: 'room', scope: 'occurrence', room: '3.12', date: thursday, time: '12:15', original: '9.11' })).toBeNull();
  });
});

describe('CHANGE_FORM_COPY and sendErrorMessage', () => {
  test('exposes required Polish offline and error banner copy', () => {
    expect(CHANGE_FORM_COPY.offlineTitle).toBe('Jesteś offline');
    expect(CHANGE_FORM_COPY.offlineMessage).toBe(
      'Bez internetu zmiana nie trafi do planu studentów. Formularz zostanie zachowany, wyślesz go po połączeniu.',
    );
    expect(CHANGE_FORM_COPY.offlineButtonLabel).toBe('Wyślesz po połączeniu z internetem');
    expect(CHANGE_FORM_COPY.errorTitle).toBe('Nie udało się zapisać zmiany');
    expect(CHANGE_FORM_COPY.errorDescription).toBe(
      'Serwer nie odpowiedział. Plan studentów się nie zmienił i nikt nie dostał powiadomienia. Dane w formularzu zostały, spróbuj ponownie.',
    );
    expect(CHANGE_FORM_COPY.retryLabel).toBe('Spróbuj ponownie');
  });

  test('maps submit error codes and missing errors to Polish descriptions', () => {
    expect(sendErrorMessage('unavailable')).toBe(CHANGE_FORM_COPY.errorDescription);
    expect(sendErrorMessage('not-allowed')).toBe(CHANGE_FORM_COPY.errorNotAllowedDescription);
    expect(sendErrorMessage('invalid-input')).toBe(CHANGE_FORM_COPY.errorInvalidInputDescription);
    expect(sendErrorMessage(null)).toBe(CHANGE_FORM_COPY.errorDescription);
    expect(sendErrorMessage(undefined)).toBe(CHANGE_FORM_COPY.errorDescription);
  });
});

describe('toSubmitInput', () => {
  test('includes trimmed room and comment for room change and omits dayId and startTime', () => {
    expect(
      toSubmitInput(
        gl1,
        { kind: 'room', scope: 'occurrence', room: '  3.12  ', date: thursday, time: '12:15', original: '9.11' },
        '  W 2.14 nie działa rzutnik.  ',
      ),
    ).toEqual({
      classId: 'lect-gl1-l3',
      kind: 'room',
      scope: 'occurrence',
      room: '3.12',
      comment: 'W 2.14 nie działa rzutnik.',
    });
  });

  test('includes dayId and startTime for time change and omits room and blank comment', () => {
    expect(
      toSubmitInput(
        gl1,
        { kind: 'time', scope: 'series', room: '3.12', date: thursday, time: '12:15', original: '9.11' },
        '   ',
      ),
    ).toEqual({
      classId: 'lect-gl1-l3',
      kind: 'time',
      scope: 'series',
      dayId: 'thu-12',
      startTime: '12:15',
    });
  });

  test('omits room, dayId, and startTime for cancellation', () => {
    expect(
      toSubmitInput(gl1, { kind: 'cancellation', scope: 'occurrence', room: '3.12', date: thursday, time: '12:15', original: '9.11' }),
    ).toEqual({
      classId: 'lect-gl1-l3',
      kind: 'cancellation',
      scope: 'occurrence',
    });
  });

  test('includes room, dayId, startTime, and comment for extra class even when studentClassId is null', () => {
    expect(
      toSubmitInput(
        gl7,
        { kind: 'extra', scope: 'occurrence', room: ' 1.05 ', date: thursday, time: '14:00', original: '9.11' },
        'Konsultacje przed kolokwium.',
      ),
    ).toEqual({
      classId: 'lect-gl7',
      kind: 'extra',
      scope: 'occurrence',
      room: '1.05',
      dayId: 'thu-12',
      startTime: '14:00',
      comment: 'Konsultacje przed kolokwium.',
    });
  });

  test('produces identical payloads across repeated retry calls without mutating inputs', () => {
    const form = { kind: 'room' as const, scope: 'occurrence' as const, room: '3.12', date: thursday, time: '12:15', original: '9.11' };
    const first = toSubmitInput(gl1, form, 'Przeniesione do nowej sali.');
    const second = toSubmitInput(gl1, form, 'Przeniesione do nowej sali.');

    expect(second).toEqual(first);
  });
});

describe('resolveChangeFormState', () => {
  test('returns idle online state with standard vs cancellation button labels and variants', () => {
    for (const kind of ['room', 'time', 'extra'] as const) {
      expect(resolveChangeFormState({ kind, isOffline: false, saving: false })).toEqual({
        banner: 'none',
        buttonLabel: 'Zapisz zmianę w planie',
        buttonVariant: 'primary',
        buttonDisabled: false,
        buttonLoading: false,
        canSubmit: true,
        errorRetrying: false,
      });
    }

    expect(resolveChangeFormState({ kind: 'cancellation', isOffline: false, saving: false })).toEqual({
      banner: 'none',
      buttonLabel: 'Odwołaj zajęcia',
      buttonVariant: 'danger',
      buttonDisabled: false,
      buttonLoading: false,
      canSubmit: true,
      errorRetrying: false,
    });
  });

  test('returns active loading state without disabling button when saving online', () => {
    expect(resolveChangeFormState({ kind: 'room', isOffline: false, saving: true })).toEqual({
      banner: 'none',
      buttonLabel: 'Zapisywanie…',
      buttonVariant: 'primary',
      buttonDisabled: false,
      buttonLoading: true,
      canSubmit: false,
      errorRetrying: false,
    });
  });

  test('shows error banner while allowing retry when online and idle after failure', () => {
    expect(
      resolveChangeFormState({ kind: 'cancellation', isOffline: false, saving: false, submitError: 'unavailable' }),
    ).toEqual({
      banner: 'error',
      buttonLabel: 'Odwołaj zajęcia',
      buttonVariant: 'danger',
      buttonDisabled: false,
      buttonLoading: false,
      canSubmit: true,
      errorRetrying: false,
    });
  });

  test('keeps error banner mounted with errorRetrying true while retrying after failure', () => {
    expect(
      resolveChangeFormState({ kind: 'room', isOffline: false, saving: true, submitError: 'unavailable' }),
    ).toEqual({
      banner: 'error',
      buttonLabel: 'Zapisywanie…',
      buttonVariant: 'primary',
      buttonDisabled: false,
      buttonLoading: true,
      canSubmit: false,
      errorRetrying: true,
    });
  });

  test('disables submission and shows offline banner and button label when offline', () => {
    expect(resolveChangeFormState({ kind: 'room', isOffline: true, saving: false })).toEqual({
      banner: 'offline',
      buttonLabel: 'Wyślesz po połączeniu z internetem',
      buttonVariant: 'primary',
      buttonDisabled: true,
      buttonLoading: false,
      canSubmit: false,
      errorRetrying: false,
    });
  });

  test('gives offline precedence over send error and saving flags', () => {
    expect(
      resolveChangeFormState({ kind: 'cancellation', isOffline: true, saving: false, submitError: 'unavailable' }),
    ).toEqual({
      banner: 'offline',
      buttonLabel: 'Wyślesz po połączeniu z internetem',
      buttonVariant: 'danger',
      buttonDisabled: true,
      buttonLoading: false,
      canSubmit: false,
      errorRetrying: false,
    });

    expect(
      resolveChangeFormState({ kind: 'room', isOffline: true, saving: true, submitError: 'not-allowed' }),
    ).toEqual({
      banner: 'offline',
      buttonLabel: 'Wyślesz po połączeniu z internetem',
      buttonVariant: 'primary',
      buttonDisabled: true,
      buttonLoading: false,
      canSubmit: false,
      errorRetrying: false,
    });
  });
});

describe('dates of the current week', () => {
  const week = datedWeek(SCHEDULE_DAYS, WINTER_SEMESTER_2026, '2026-11-30');

  test('the form offers the days of the live week', () => {
    const options = dateOptions(week, WINTER_SEMESTER_2026);

    expect(options.map((option) => option.label)).toEqual(['30.11.2026', '1.12.2026', '2.12.2026', '3.12.2026', '4.12.2026']);
    expect(options.map((option) => option.weekday)).toEqual(['poniedziałek', 'wtorek', 'środa', 'czwartek', 'piątek']);
    expect(options[0]).toEqual({ dayId: 'mon-9', label: '30.11.2026', weekday: 'poniedziałek', short: '30.11' });
  });

  test('the summary names the date of the class in the live week', () => {
    const date = dateOptions(week, WINTER_SEMESTER_2026)[3];

    expect(describeChange(gl1, { kind: 'room', scope: 'occurrence', room: '3.12', date, time: '12:15', original: '30.11' })).toBe(
      'Bazy danych LAB, GL1 L3: sala 2.14 → 3.12 w poniedziałek 30.11.',
    );
    expect(describeChange(gl1, { kind: 'time', scope: 'occurrence', room: '3.12', date, time: '12:15', original: '30.11' })).toBe(
      'Bazy danych LAB, GL1 L3: nowy termin czwartek 3.12, 12:15.',
    );
  });

  test('a day off is marked in the form', () => {
    const options = dateOptions(datedWeek(SCHEDULE_DAYS, WINTER_SEMESTER_2026, '2026-12-21'), WINTER_SEMESTER_2026);

    expect(options[1].label).toBe('22.12.2026');
    expect(options[2].label).toBe('23.12.2026 · Przerwa świąteczna');
  });

  test('the cancellation warning names that date', () => {
    expect(cancelNote(gl1, 'occurrence', '30.11')).toBe('Zajęcia 30.11 znikną z planu 16 studentów.');
  });

  test('the lecturer header names the Monday of the live week', () => {
    expect(lecturerHeader(week)).toBe('Poniedziałek, 30 listopada · dr Anna Nowak');
  });
});
