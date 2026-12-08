import assert from 'node:assert/strict';
import test from 'node:test';
import { mapReaderOutput, type ReaderClass, type ReaderSuccess } from '../src/imports/pdf-reader-map.ts';

function readerClass(overrides: Partial<ReaderClass> = {}): ReaderClass {
  return {
    file: 'plan.pdf',
    page: 1,
    day: 'mon',
    start: '10:30',
    end: '12:45',
    subject: 'Procesy chemiczne w inzynierii materiałowej',
    kind: 'lecture',
    group: null,
    room: 'F202',
    lecturer: 'ADa',
    week: null,
    ...overrides,
  };
}

function output(
  classes: ReaderClass[],
  layout: 'grid' | 'cards' = 'grid',
  warnings: ReaderSuccess['warnings'] = [],
): ReaderSuccess {
  return { layout, error: null, classes, warnings };
}

test('a grid lecture without group maps to a weekly in-person LECTURE entry', () => {
  const result = mapReaderOutput(output([readerClass()]));

  assert.equal(result.format, 'pdf');
  assert.deepEqual(result.errors, []);
  assert.deepEqual(result.warnings, []);
  assert.deepEqual(result.groups, []);
  assert.deepEqual(result.entries, [
    {
      row: 1,
      weekday: 1,
      subjectName: 'Procesy chemiczne w inzynierii materiałowej',
      subjectCode: 'PCIM',
      lecturerDisplayName: 'ADa',
      lecturerFirstName: null,
      lecturerLastName: 'ADa',
      classType: 'LECTURE',
      classTypeRaw: 'W',
      groupCode: null,
      parentGroupCode: null,
      groupKind: null,
      roomCode: 'F202',
      deliveryMode: 'IN_PERSON',
      startTime: '10:30',
      endTime: '12:45',
      recurrence: 'WEEKLY',
      recurrenceNote: null,
    },
  ]);
});

test('days map to weekday numbers from monday to sunday', () => {
  const days = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;
  const result = mapReaderOutput(output(days.map((day) => readerClass({ day }))));

  assert.deepEqual(
    result.entries.map((entry) => entry.weekday),
    [1, 2, 3, 4, 5, 6, 7],
  );
});

test('exercise, lab and project kinds map to their class types', () => {
  const result = mapReaderOutput(
    output([
      readerClass({ kind: 'exercise' }),
      readerClass({ kind: 'lab' }),
      readerClass({ kind: 'project' }),
    ]),
  );

  assert.deepEqual(
    result.entries.map((entry) => [entry.classType, entry.classTypeRaw]),
    [
      ['EXERCISE', 'ćw'],
      ['LAB', 'lab'],
      ['PROJECT', 'proj'],
    ],
  );
});

test('kind other becomes a LECTURE with a warning naming the subject', () => {
  const result = mapReaderOutput(
    output([readerClass({ kind: 'other', subject: 'Technologia informacyjna', page: 3 })]),
  );

  assert.equal(result.entries[0]?.classType, 'LECTURE');
  assert.equal(result.entries[0]?.classTypeRaw, '?');
  assert.deepEqual(result.warnings, [
    'plan.pdf · s. 3 · Nieznany rodzaj zajęć, przyjęto wykład · Technologia informacyjna',
  ]);
});

test('a K01 group of an unknown kind becomes an OTHER group, not a dean group', () => {
  const result = mapReaderOutput(output([readerClass({ kind: 'other', group: 'K01' })]));

  assert.deepEqual(result.groups, [{ code: 'K01', kind: 'OTHER', parentCode: null }]);
  assert.equal(result.entries[0]?.groupKind, 'OTHER');
});

test('week A and B become WEEK_A and WEEK_B with a note and null stays weekly', () => {
  const result = mapReaderOutput(
    output([readerClass({ week: 'A' }), readerClass({ week: 'B' }), readerClass({ week: null })], 'cards'),
  );

  assert.deepEqual(
    result.entries.map((entry) => [entry.recurrence, entry.recurrenceNote]),
    [
      ['WEEK_A', 'Tydzień A'],
      ['WEEK_B', 'Tydzień B'],
      ['WEEKLY', null],
    ],
  );
});

test('an ONLINE room becomes an online entry without a room code', () => {
  const result = mapReaderOutput(output([readerClass({ room: 'ONLINE' })], 'cards'));

  assert.equal(result.entries[0]?.deliveryMode, 'ONLINE');
  assert.equal(result.entries[0]?.roomCode, null);
});

test('a missing room stays an in-person entry with a null room code', () => {
  const result = mapReaderOutput(output([readerClass({ room: null })]));

  assert.equal(result.entries[0]?.deliveryMode, 'IN_PERSON');
  assert.equal(result.entries[0]?.roomCode, null);
});

test('a missing lecturer maps to null names', () => {
  const result = mapReaderOutput(output([readerClass({ lecturer: null })]));

  assert.equal(result.entries[0]?.lecturerDisplayName, null);
  assert.equal(result.entries[0]?.lecturerFirstName, null);
  assert.equal(result.entries[0]?.lecturerLastName, null);
});

test('card lecturers in surname-first form are split into first and last name', () => {
  const result = mapReaderOutput(output([readerClass({ lecturer: 'Swałdek Krzysztof' })], 'cards'));

  assert.equal(result.entries[0]?.lecturerFirstName, 'Krzysztof');
  assert.equal(result.entries[0]?.lecturerLastName, 'Swałdek');
});

test('grid lecturer codes are kept whole as the last name', () => {
  const result = mapReaderOutput(output([readerClass({ lecturer: 'NNo, BBu' })]));

  assert.equal(result.entries[0]?.lecturerDisplayName, 'NNo, BBu');
  assert.equal(result.entries[0]?.lecturerFirstName, null);
  assert.equal(result.entries[0]?.lecturerLastName, 'NNo, BBu');
});

test('card groups get kinds from their text and are listed once each', () => {
  const result = mapReaderOutput(
    output(
      [
        readerClass({ kind: 'lab', group: 'GL4' }),
        readerClass({ kind: 'lab', group: 'GL4', day: 'tue' }),
        readerClass({ kind: 'lab', group: 'wybór W2 / grupa obieralna 1' }),
      ],
      'cards',
    ),
  );

  assert.deepEqual(result.groups, [
    { code: 'GL4', kind: 'DEAN', parentCode: null },
    { code: 'wybór W2 / grupa obieralna 1', kind: 'ELECTIVE', parentCode: null },
  ]);
});

test('reader warnings are formatted with the original file name, page, Polish label and printed text', () => {
  const names = new Map([['file-0.pdf', 'pon.pdf']]);
  const result = mapReaderOutput(
    output([], 'cards', [
      { file: 'file-0.pdf', page: 2, problem: 'unplaced-line', text: 'Zajęcia odwołane' },
      { file: 'file-0.pdf', page: 2, problem: 'card-without-day', text: 'Fizyka' },
      { file: 'file-0.pdf', page: 4, problem: 'class-without-time', text: 'Chemia' },
      { file: 'file-0.pdf', page: 5, problem: 'unknown-week-marker', text: 'Tydzień C' },
    ]),
    names,
  );

  assert.deepEqual(result.warnings, [
    'pon.pdf · s. 2 · Linia nie pasuje do żadnego pola zajęć · Zajęcia odwołane',
    'pon.pdf · s. 2 · Zajęcia przed nagłówkiem dnia, pominięto · Fizyka',
    'pon.pdf · s. 4 · Zajęcia bez godzin, pominięto · Chemia',
    'pon.pdf · s. 5 · Nieznany znacznik tygodnia, przyjęto każdy tydzień · Tydzień C',
  ]);
});

test('zero classes map to an empty result with no errors', () => {
  const result = mapReaderOutput(output([]));

  assert.deepEqual(result.entries, []);
  assert.deepEqual(result.errors, []);
});
