import { describe, expect, test } from '@jest/globals';

import { describeChange, DATE_OPTIONS, pushNote, toNotice } from '@/data/change-form';
import { LECTURER_CLASSES } from '@/data/mock-lecturer';

const gl1 = LECTURER_CLASSES[0];
const gl7 = LECTURER_CLASSES[1];
const thursday = DATE_OPTIONS.find((d) => d.dayId === 'thu-12')!;

describe('describeChange', () => {
  test('room change for one date uses the prototype copy', () => {
    expect(describeChange(gl1, { kind: 'room', scope: 'occurrence', room: '3.12', date: thursday, time: '12:15' })).toBe(
      'Bazy danych LAB, GL1 L3: sala 2.14 → 3.12 w poniedziałek 9.11.',
    );
  });

  test('room change for the whole series', () => {
    expect(describeChange(gl1, { kind: 'room', scope: 'series', room: '3.12', date: thursday, time: '12:15' })).toBe(
      'Bazy danych LAB, GL1 L3: sala 2.14 → 3.12 na całą serię.',
    );
  });

  test('new date names the weekday, date and time', () => {
    expect(describeChange(gl1, { kind: 'time', scope: 'occurrence', room: '3.12', date: thursday, time: '12:15' })).toBe(
      'Bazy danych LAB, GL1 L3: nowy termin czwartek 12.11, 12:15.',
    );
  });

  test('cancellation for one date and for the series', () => {
    const base = { room: '3.12', date: thursday, time: '12:15' };
    expect(describeChange(gl1, { ...base, kind: 'cancellation', scope: 'occurrence' })).toBe(
      'Bazy danych LAB, GL1 L3: zajęcia 9.11 odwołane.',
    );
    expect(describeChange(gl1, { ...base, kind: 'cancellation', scope: 'series' })).toBe(
      'Bazy danych LAB, GL1 L3: cała seria odwołana.',
    );
  });

  test('extra class names the date, time and room', () => {
    expect(describeChange(gl1, { kind: 'extra', scope: 'occurrence', room: '3.12', date: thursday, time: '12:15' })).toBe(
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
    expect(toNotice(gl1, { kind: 'time', scope: 'occurrence', room: '3.12', date: thursday, time: '12:15' })).toEqual({
      classId: 'mon-2',
      kind: 'time',
      scope: 'occurrence',
      room: '3.12',
      dayId: 'thu-12',
      startTime: '12:15',
    });
  });

  test('returns null for a group the demo student is not in', () => {
    expect(toNotice(gl7, { kind: 'room', scope: 'occurrence', room: '3.12', date: thursday, time: '12:15' })).toBeNull();
  });
});
