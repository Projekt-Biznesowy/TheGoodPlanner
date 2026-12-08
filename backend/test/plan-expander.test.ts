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

test('parseSelectedDates ignores room numbers and dotted time ranges while parsing valid short dates', () => {
  const dates = parseSelectedDates(
    's. 2.11, sala 3.05, 10.15-11.45, 19.11, 07.01.2027',
    '2026-10-01',
    '2027-01-31',
  );
  assert.deepEqual(dates, ['2026-11-19', '2027-01-07']);
});

test('expandSeriesDates honors bez exclusions, half-semester ranges, and od anchors consistently across ranges', () => {
  const daysOff = new Set(WINTER_2026.daysOff.map((d) => d.date));

  const withoutExcluded = expandSeriesDates(
    { weekday: 1, recurrence: 'WEEKLY', recurrenceNote: 'bez 09.11, 23.11' },
    WINTER_2026,
    daysOff,
    { from: '2026-11-09', to: '2026-11-30' },
  );
  assert.deepEqual(withoutExcluded, ['2026-11-16', '2026-11-30']);

  const firstHalfAll = expandSeriesDates(
    { weekday: 1, recurrence: 'WEEKLY', recurrenceNote: 'I połowa' },
    WINTER_2026,
    daysOff,
  );
  const firstHalfLateWeek = expandSeriesDates(
    { weekday: 1, recurrence: 'WEEKLY', recurrenceNote: 'I połowa' },
    WINTER_2026,
    daysOff,
    { from: '2026-12-01', to: '2027-01-31' },
  );
  assert.deepEqual(
    firstHalfLateWeek,
    firstHalfAll.filter((d) => d >= '2026-12-01'),
  );

  const allDates = expandSeriesDates(
    { weekday: 1, recurrence: 'WEEKLY', recurrenceNote: null },
    WINTER_2026,
    daysOff,
  );
  const secondHalfAll = expandSeriesDates(
    { weekday: 1, recurrence: 'WEEKLY', recurrenceNote: 'II połowa' },
    WINTER_2026,
    daysOff,
  );
  assert.deepEqual(firstHalfAll, allDates.slice(0, Math.ceil(allDates.length / 2)));
  assert.deepEqual(secondHalfAll, allDates.slice(Math.floor(allDates.length / 2)));

  const anchoredBiweekly = expandSeriesDates(
    { weekday: 1, recurrence: 'WEEKLY', recurrenceNote: 'od 16.11, co 2 tygodnie' },
    WINTER_2026,
    daysOff,
    { from: '2026-11-09', to: '2026-12-06' },
  );
  assert.deepEqual(anchoredBiweekly, ['2026-11-16', '2026-11-30']);
});

test('buildEffectiveOccurrences keeps multiple rows per date, moves time-changed occurrences without ghosts, switches Zdalnie/physical deliveryMode, merges notices, and avoids contradictory cancelled state', () => {
  const seriesA: SeriesRecord = {
    id: '11111111-1111-4111-8111-111111111111',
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
    groupLabel: 'Cały rocznik',
  };

  const seriesB: SeriesRecord = {
    id: '11111111-1111-4111-8111-111111111112',
    subjectName: 'Sieci komputerowe',
    subjectCode: 'SK',
    classType: 'LAB',
    weekday: 2,
    startTime: '10:15:00',
    endTime: '11:45:00',
    roomCode: '2.14',
    lecturerName: 'dr Anna Nowak',
    deliveryMode: 'IN_PERSON',
    recurrence: 'WEEKLY',
    recurrenceNote: null,
    teamsLink: 'https://teams.microsoft.com/l/meetup-join/example',
    groupLabel: 'L3',
  };

  const seriesC: SeriesRecord = {
    id: '11111111-1111-4111-8111-111111111113',
    subjectName: 'Matematyka',
    subjectCode: 'MAT',
    classType: 'EXERCISE',
    weekday: 4,
    startTime: '12:00:00',
    endTime: '13:30:00',
    roomCode: '1.04',
    lecturerName: 'dr Jan Kowalski',
    deliveryMode: 'IN_PERSON',
    recurrence: 'WEEKLY',
    recurrenceNote: null,
    teamsLink: null,
    groupLabel: 'C2',
  };

  const occRows: OccurrenceRecord[] = [
    {
      id: '22222222-2222-4222-8222-222222222211',
      classSeriesId: seriesA.id,
      date: '2026-11-09',
      startTime: '08:30:00',
      endTime: '10:00:00',
      roomCode: 'A-1',
      deliveryMode: 'IN_PERSON',
      status: 'SCHEDULED',
      teamsLink: null,
    },
    {
      id: '22222222-2222-4222-8222-222222222212',
      classSeriesId: seriesA.id,
      date: '2026-11-09',
      startTime: '14:00:00',
      endTime: '15:30:00',
      roomCode: 'A-2',
      deliveryMode: 'IN_PERSON',
      status: 'SCHEDULED',
      teamsLink: null,
    },
    {
      id: '22222222-2222-4222-8222-222222222213',
      classSeriesId: seriesB.id,
      date: '2026-11-12',
      startTime: '10:15:00',
      endTime: '11:45:00',
      roomCode: '2.14',
      deliveryMode: 'IN_PERSON',
      status: 'CHANGED',
      teamsLink: null,
    },
    {
      id: '22222222-2222-4222-8222-222222222214',
      classSeriesId: seriesC.id,
      date: '2026-11-12',
      startTime: '12:00:00',
      endTime: '13:30:00',
      roomCode: '1.04',
      deliveryMode: 'IN_PERSON',
      status: 'CANCELLED',
      teamsLink: null,
    },
  ];

  const notices: ChangeNoticeRecord[] = [
    {
      id: '33333333-3333-4333-8333-333333333311',
      kind: 'ROOM_CHANGE',
      scope: 'OCCURRENCE',
      classOccurrenceId: '22222222-2222-4222-8222-222222222211',
      classSeriesId: null,
      newRoomCode: 'Zdalnie',
      newDate: null,
      newStartTime: null,
      newEndTime: null,
      comment: 'Zdalnie na Teams',
      createdAt: '2026-11-01T10:00:00.000Z',
    },
    {
      id: '33333333-3333-4333-8333-333333333312',
      kind: 'TIME_CHANGE',
      scope: 'OCCURRENCE',
      classOccurrenceId: '22222222-2222-4222-8222-222222222211',
      classSeriesId: null,
      newRoomCode: null,
      newDate: '2026-11-17',
      newStartTime: '11:00:00',
      newEndTime: '12:30:00',
      comment: 'Przesunięte na wtorek w kolejnym tygodniu',
      createdAt: '2026-11-02T10:00:00.000Z',
    },
    {
      id: '33333333-3333-4333-8333-333333333313',
      kind: 'TIME_CHANGE',
      scope: 'OCCURRENCE',
      classOccurrenceId: '22222222-2222-4222-8222-222222222213',
      classSeriesId: null,
      newRoomCode: null,
      newDate: '2026-11-12',
      newStartTime: '15:00:00',
      newEndTime: '16:30:00',
      comment: 'Zmiana na czwartek',
      createdAt: '2026-11-03T10:00:00.000Z',
    },
    {
      id: '33333333-3333-4333-8333-333333333314',
      kind: 'ROOM_CHANGE',
      scope: 'OCCURRENCE',
      classOccurrenceId: '22222222-2222-4222-8222-222222222214',
      classSeriesId: null,
      newRoomCode: '3.05',
      newDate: null,
      newStartTime: null,
      newEndTime: null,
      comment: 'Ignorowana zmiana sali po odwołaniu',
      createdAt: '2026-11-04T10:00:00.000Z',
    },
  ];

  const weekA = buildEffectiveOccurrences({
    seriesList: [seriesA, seriesB, seriesC],
    occurrenceRows: occRows,
    changeNotices: notices,
    calendar: WINTER_2026,
    range: { from: '2026-11-09', to: '2026-11-15' },
  });

  assert.deepEqual(
    weekA.map((o) => `${o.date}:${o.startTime}:${o.subjectCode}:${o.status}`),
    [
      '2026-11-09:14:00:SO:SCHEDULED',
      '2026-11-12:12:00:MAT:CANCELLED',
      '2026-11-12:15:00:SK:CHANGED',
    ],
  );
  assert.equal(weekA[1].changeNotice, null);

  const weekB = buildEffectiveOccurrences({
    seriesList: [seriesA],
    occurrenceRows: occRows,
    changeNotices: notices,
    calendar: WINTER_2026,
    range: { from: '2026-11-16', to: '2026-11-22' },
  });

  assert.deepEqual(
    weekB.map((o) => `${o.date}:${o.startTime}:${o.roomCode}:${o.deliveryMode}:${o.status}`),
    [
      '2026-11-16:08:30:A-1:IN_PERSON:SCHEDULED',
      '2026-11-17:11:00:Zdalnie:ONLINE:CHANGED',
    ],
  );

  const seriesCancelWithOccOverride = buildEffectiveOccurrences({
    seriesList: [seriesC],
    occurrenceRows: [
      {
        id: '22222222-2222-4222-8222-222222222215',
        classSeriesId: seriesC.id,
        date: '2026-11-12',
        startTime: '12:00:00',
        endTime: '13:30:00',
        roomCode: null,
        deliveryMode: 'ONLINE',
        status: 'SCHEDULED',
        teamsLink: null,
      },
    ],
    changeNotices: [
      {
        id: '33333333-3333-4333-8333-333333333315',
        kind: 'CANCELLATION',
        scope: 'SERIES',
        classOccurrenceId: null,
        classSeriesId: seriesC.id,
        newRoomCode: null,
        newDate: null,
        newStartTime: null,
        newEndTime: null,
        comment: 'Odwołana seria',
        createdAt: '2026-11-01T10:00:00.000Z',
      },
      {
        id: '33333333-3333-4333-8333-333333333316',
        kind: 'ROOM_CHANGE',
        scope: 'OCCURRENCE',
        classOccurrenceId: '22222222-2222-4222-8222-222222222215',
        classSeriesId: null,
        newRoomCode: '2.08',
        newDate: null,
        newStartTime: null,
        newEndTime: null,
        comment: 'Jednak odbywa się w 2.08',
        createdAt: '2026-11-05T10:00:00.000Z',
      },
    ],
    calendar: WINTER_2026,
    range: { from: '2026-11-09', to: '2026-11-15' },
  });

  assert.equal(seriesCancelWithOccOverride.length, 1);
  assert.equal(seriesCancelWithOccOverride[0].status, 'CHANGED');
  assert.equal(seriesCancelWithOccOverride[0].roomCode, '2.08');
  assert.equal(seriesCancelWithOccOverride[0].deliveryMode, 'IN_PERSON');
  assert.equal(seriesCancelWithOccOverride[0].changeNotice?.kind, 'ROOM_CHANGE');
});
