import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  buildEffectiveOccurrences,
  expandSeriesDates,
  parseSelectedDates,
  weekParity,
  type ChangeNoticeRecord,
  type OccurrenceRecord,
  type SemesterCalendar,
  type SeriesRecord,
} from '../src/plans/plan-expander.ts';

const WINTER_2026: SemesterCalendar = {
  startDate: '2026-10-01',
  endDate: '2027-01-31',
  weekAStart: '2026-11-09',
  daysOff: [
    { date: '2026-11-11', label: 'Święto Niepodległości' },
    { date: '2026-12-24', label: 'Przerwa świąteczna' },
  ],
};

test('weekParity alternates A and B both before and after weekAStart', () => {
  assert.equal(weekParity('2026-11-09', '2026-11-09'), 'A');
  assert.equal(weekParity('2026-11-13', '2026-11-09'), 'A');
  assert.equal(weekParity('2026-11-16', '2026-11-09'), 'B');
  assert.equal(weekParity('2026-11-02', '2026-11-09'), 'B');
  assert.equal(weekParity('2026-10-26', '2026-11-09'), 'A');
});

test('parseSelectedDates parses ISO, DD.MM.YYYY, and DD.MM dates within semester bounds', () => {
  const dates = parseSelectedDates(
    '2026-10-15, 19.11.2026, 07.01, 2027-03-01',
    '2026-10-01',
    '2027-01-31',
  );
  assert.deepEqual(dates, ['2026-10-15', '2026-11-19', '2027-01-07']);
});

test('expandSeriesDates filters out days off and separates WEEK_A and WEEK_B across consecutive weeks', () => {
  const daysOff = new Set(WINTER_2026.daysOff.map((d) => d.date));
  const twoWeeks = { from: '2026-11-09', to: '2026-11-22' };

  const wedWeekly = expandSeriesDates(
    { weekday: 3, recurrence: 'WEEKLY', recurrenceNote: null },
    WINTER_2026,
    daysOff,
    twoWeeks,
  );
  assert.deepEqual(wedWeekly, ['2026-11-18']);

  const monA = expandSeriesDates(
    { weekday: 1, recurrence: 'WEEK_A', recurrenceNote: null },
    WINTER_2026,
    daysOff,
    twoWeeks,
  );
  assert.deepEqual(monA, ['2026-11-09']);

  const monB = expandSeriesDates(
    { weekday: 1, recurrence: 'WEEK_B', recurrenceNote: null },
    WINTER_2026,
    daysOff,
    twoWeeks,
  );
  assert.deepEqual(monB, ['2026-11-16']);
});

test('buildEffectiveOccurrences applies cancellation and room change notices with occurrence overriding series', () => {
  const seriesA: SeriesRecord = {
    id: '11111111-1111-4111-8111-111111111101',
    subjectName: 'Systemy operacyjne',
    subjectCode: 'SO',
    classType: 'LECTURE',
    weekday: 1,
    startTime: '08:30:00',
    endTime: '10:00:00',
    roomCode: 'A-1',
    lecturerName: 'dr Marek Wójcik',
    deliveryMode: 'IN_PERSON',
    recurrence: 'WEEKLY',
    recurrenceNote: null,
    teamsLink: null,
    groupLabel: 'GL1',
  };

  const seriesB: SeriesRecord = {
    id: '11111111-1111-4111-8111-111111111102',
    subjectName: 'Bazy danych',
    subjectCode: 'BD',
    classType: 'LAB',
    weekday: 2,
    startTime: '10:15:00',
    endTime: '11:45:00',
    roomCode: 'L-204',
    lecturerName: 'dr Anna Nowak',
    deliveryMode: 'IN_PERSON',
    recurrence: 'WEEKLY',
    recurrenceNote: null,
    teamsLink: null,
    groupLabel: 'L3',
  };

  const occRow: OccurrenceRecord = {
    id: '22222222-2222-4222-8222-222222222201',
    classSeriesId: seriesA.id,
    date: '2026-11-09',
    startTime: '08:30:00',
    endTime: '10:00:00',
    roomCode: 'A-1',
    deliveryMode: 'IN_PERSON',
    status: 'SCHEDULED',
    teamsLink: null,
  };

  const notices: ChangeNoticeRecord[] = [
    {
      id: '33333333-3333-4333-8333-333333333301',
      kind: 'ROOM_CHANGE',
      scope: 'SERIES',
      classOccurrenceId: null,
      classSeriesId: seriesA.id,
      newRoomCode: 'B-2',
      newDate: null,
      newStartTime: null,
      newEndTime: null,
      comment: 'Stała zmiana sali',
      createdAt: '2026-11-01T10:00:00.000Z',
    },
    {
      id: '33333333-3333-4333-8333-333333333302',
      kind: 'CANCELLATION',
      scope: 'OCCURRENCE',
      classOccurrenceId: occRow.id,
      classSeriesId: null,
      newRoomCode: null,
      newDate: null,
      newStartTime: null,
      newEndTime: null,
      comment: 'Choroba prowadzącego',
      createdAt: '2026-11-08T10:00:00.000Z',
    },
    {
      id: '33333333-3333-4333-8333-333333333303',
      kind: 'ROOM_CHANGE',
      scope: 'SERIES',
      classOccurrenceId: null,
      classSeriesId: seriesB.id,
      newRoomCode: 'C-301',
      newDate: null,
      newStartTime: null,
      newEndTime: null,
      comment: 'Przeniesione do C-301',
      createdAt: '2026-11-02T10:00:00.000Z',
    },
  ];

  const occurrences = buildEffectiveOccurrences({
    seriesList: [seriesA, seriesB],
    occurrenceRows: [occRow],
    changeNotices: notices,
    calendar: WINTER_2026,
    range: { from: '2026-11-09', to: '2026-11-15' },
  });

  assert.equal(occurrences.length, 2);

  assert.equal(occurrences[0].subjectCode, 'SO');
  assert.equal(occurrences[0].status, 'CANCELLED');
  assert.equal(occurrences[0].changeNotice?.kind, 'CANCELLATION');
  assert.equal(occurrences[0].changeNotice?.scope, 'OCCURRENCE');

  assert.equal(occurrences[1].subjectCode, 'BD');
  assert.equal(occurrences[1].status, 'CHANGED');
  assert.equal(occurrences[1].roomCode, 'C-301');
  assert.equal(occurrences[1].changeNotice?.kind, 'ROOM_CHANGE');
});
