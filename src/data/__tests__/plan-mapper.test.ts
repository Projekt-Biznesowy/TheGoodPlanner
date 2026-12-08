import { describe, expect, test } from '@jest/globals';

import { dayContent } from '@/data/day-plan';
import { EMPTY_FILTERS } from '@/data/field-plan';
import {
  applyPersonalizationOverlay,
  deriveLecturerCalendar,
  derivePlanRepositoryState,
  formatGroupsLabel,
  hiddenIdsForDay,
  isClassHidden,
  isPlanVersionOutdated,
  mapChangeKind,
  mapClassType,
  mapLecturerPlanResponse,
  mapMyPlanResponse,
  mapOccurrencesToWeekDays,
  mapPlanOccurrence,
  mapRecurrence,
  mapSemesterCalendar,
  resolveBannerTimestamp,
} from '@/data/plan-mapper';
import { WINTER_SEMESTER_2026 } from '@/data/mock-semester';
import type { UserPlanPersonalization } from '@/data/plan-personalization';
import type { FieldClass } from '@/services/field-plan-types';
import type {
  ClassType,
  LecturerPlanResponse,
  MyPlanResponse,
  PlanOccurrence,
} from '@/services/plan-types';

const makeOccurrence = (overrides: Partial<PlanOccurrence> = {}): PlanOccurrence => ({
  id: 'occ-1',
  seriesId: 'series-1',
  date: '2026-11-09',
  weekday: 1,
  startTime: '08:30',
  endTime: '10:00',
  kind: 'LECTURE',
  subjectName: 'Systemy operacyjne',
  subjectCode: 'SO',
  roomCode: 'A-1',
  lecturerName: 'dr hab. Marek Wójcik',
  deliveryMode: 'IN_PERSON',
  recurrence: 'WEEKLY',
  status: 'SCHEDULED',
  teamsLink: null,
  groupLabel: 'GL1–GL3',
  changeNotice: null,
  ...overrides,
});

const makeMyPlanResponse = (overrides: Partial<MyPlanResponse> = {}): MyPlanResponse => ({
  planVersion: 4,
  planHash: 'sha256:hash-4',
  savedAt: '2026-12-07T09:30:05.000Z',
  cohort: {
    id: 'cohort-1',
    facultyCode: 'WIiM',
    fieldName: 'Informatyka',
    degree: 'FIRST',
    studyMode: 'FULL_TIME',
    academicYear: '2026/2027',
    semester: 3,
    specialization: null,
  },
  groups: {
    deanGroup: 'GL1',
    labGroup: 'L3',
    exerciseGroup: 'C2',
    languageGroup: 'ANG-B2',
  },
  semester: {
    startDate: '2026-10-01',
    endDate: '2027-01-31',
    weekAStart: '2026-11-09',
    daysOff: [
      { date: '2026-12-24', label: 'Przerwa świąteczna' },
      { date: '2026-11-11', label: 'Święto Niepodległości' },
      { date: '2026-12-23', label: 'Przerwa świąteczna' },
    ],
  },
  occurrences: [
    makeOccurrence(),
    makeOccurrence({
      id: 'occ-2',
      seriesId: 'series-2',
      startTime: '10:15',
      endTime: '11:45',
      kind: 'LAB',
      subjectName: 'Bazy danych',
      roomCode: '2.14',
      lecturerName: 'dr Anna Nowak',
      status: 'CHANGED',
      groupLabel: 'GL1 · L3',
      changeNotice: {
        id: 'notice-1',
        kind: 'ROOM_CHANGE',
        scope: 'OCCURRENCE',
        comment: 'Sala zmieniona: 1.05 → 2.14',
      },
    }),
  ],
  personalization: {
    addedSeriesIds: [],
    hiddenSeriesIds: [],
  },
  ...overrides,
});

describe('OpenAPI enum mappings', () => {
  test('maps all 9 OpenAPI ClassType values to existing ClassKind tokens', () => {
    const cases: [ClassType, string][] = [
      ['LECTURE', 'lecture'],
      ['EXERCISE', 'exercise'],
      ['LAB', 'lab'],
      ['PROJECT', 'project'],
      ['SEMINAR', 'exercise'],
      ['LANGUAGE', 'language'],
      ['PE', 'exercise'],
      ['LECTURE_LAB', 'lecture'],
      ['LECTURE_EXERCISE', 'lecture'],
    ];
    for (const [apiKind, uiKind] of cases) {
      expect(mapClassType(apiKind)).toBe(uiKind);
    }
  });

  test('maps ChangeKind and Recurrence values', () => {
    expect(mapChangeKind('ROOM_CHANGE')).toBe('room');
    expect(mapChangeKind('TIME_CHANGE')).toBe('time');
    expect(mapChangeKind('CANCELLATION')).toBe('cancellation');
    expect(mapChangeKind('EXTRA_CLASS')).toBe('extra');

    expect(mapRecurrence('WEEKLY')).toBe('weekly');
    expect(mapRecurrence('WEEK_A')).toBe('weekA');
    expect(mapRecurrence('WEEK_B')).toBe('weekB');
    expect(mapRecurrence('SELECTED_DATES')).toBeUndefined();
  });
});

describe('occurrence and semester mapping', () => {
  test('maps online class with Teams link, retaining seriesId and short times', () => {
    const mapped = mapPlanOccurrence(
      makeOccurrence({
        id: 'occ-hd',
        seriesId: 'series-hd',
        startTime: '08:00',
        endTime: '09:30',
        roomCode: 'Zdalnie',
        deliveryMode: 'ONLINE',
        recurrence: 'WEEK_A',
        teamsLink: '  https://teams.microsoft.com/l/meetup-join/123  ',
        changeNotice: {
          id: 'n-1',
          kind: 'ROOM_CHANGE',
          scope: 'SERIES',
          comment: 'Przeniesione na Teams',
        },
      }),
    );

    expect(mapped).toEqual({
      id: 'occ-hd',
      seriesId: 'series-hd',
      startTime: '8:00',
      endTime: '9:30',
      kind: 'lecture',
      title: 'Systemy operacyjne',
      room: 'Zdalnie',
      lecturer: 'dr hab. Marek Wójcik',
      groupLabel: 'GL1–GL3',
      remote: true,
      teamsUrl: 'https://teams.microsoft.com/l/meetup-join/123',
      recurrence: 'weekA',
      changeKind: 'room',
      changeNotice: 'Przeniesione na Teams',
    });
  });

  test('formats numeric room codes with s. prefix and keeps empty online room as Zdalnie', () => {
    expect(mapPlanOccurrence(makeOccurrence({ roomCode: '2.14', deliveryMode: 'IN_PERSON' })).room).toBe('s. 2.14');
    expect(mapPlanOccurrence(makeOccurrence({ roomCode: 'aula A-1', deliveryMode: 'IN_PERSON' })).room).toBe('aula A-1');
    expect(mapPlanOccurrence(makeOccurrence({ roomCode: '', deliveryMode: 'ONLINE' })).room).toBe('Zdalnie');
  });

  test('handles cancelled occurrences with or without a changeNotice comment', () => {
    const withoutNotice = mapPlanOccurrence(
      makeOccurrence({ status: 'CANCELLED', changeNotice: null }),
    );
    expect(withoutNotice.cancelled).toBe(true);
    expect(withoutNotice.changeKind).toBe('cancellation');
    expect(withoutNotice.changeNotice).toBe('Odwołane przez prowadzącego');

    const withBlankComment = mapPlanOccurrence(
      makeOccurrence({
        status: 'CHANGED',
        changeNotice: { id: 'n-2', kind: 'TIME_CHANGE', scope: 'OCCURRENCE', comment: '   ' },
      }),
    );
    expect(withBlankComment.changeKind).toBe('time');
    expect(withBlankComment.changeNotice).toBe('Zmiana terminu');
  });

  test('maps SemesterCalendar and merges adjacent days off with the same label', () => {
    const calendar = mapSemesterCalendar({
      startDate: '2026-10-01',
      endDate: '2027-01-31',
      weekAStart: '2026-11-09',
      daysOff: [
        { date: '2026-12-25', label: 'Przerwa świąteczna' },
        { date: '2026-12-23', label: 'Przerwa świąteczna' },
        { date: '2026-12-24', label: 'Przerwa świąteczna' },
        { date: '2026-11-11', label: 'Święto Niepodległości' },
        { date: '2026-12-26', label: 'Drugi dzień Świąt' },
      ],
    });

    expect(calendar).toEqual({
      start: '2026-10-01',
      end: '2027-01-31',
      weekAMonday: '2026-11-09',
      daysOff: [
        { from: '2026-11-11', to: '2026-11-11', label: 'Święto Niepodległości' },
        { from: '2026-12-23', to: '2026-12-25', label: 'Przerwa świąteczna' },
        { from: '2026-12-26', to: '2026-12-26', label: 'Drugi dzień Świąt' },
      ],
    });
  });

  test('formats groupsLabel with lab fallback to exercise or dean group only', () => {
    expect(
      formatGroupsLabel({ deanGroup: 'GL1', labGroup: 'L3', exerciseGroup: 'C2', languageGroup: 'ANG-B2' }),
    ).toBe('Z Twoich grup: GL1 · lab L3');
    expect(
      formatGroupsLabel({ deanGroup: 'GL2', labGroup: null, exerciseGroup: 'C4', languageGroup: null }),
    ).toBe('Z Twoich grup: GL2 · ćw. C4');
    expect(
      formatGroupsLabel({ deanGroup: 'GL3', labGroup: null, exerciseGroup: null, languageGroup: null }),
    ).toBe('Z Twoich grup: GL3');
  });

  test('builds sorted Mon-Fri week days and includes weekend only when weekend classes exist', () => {
    const standardWeek = mapOccurrencesToWeekDays(
      [
        makeOccurrence({ id: 'late', startTime: '14:00', endTime: '15:30', date: '2026-11-09' }),
        makeOccurrence({ id: 'early', startTime: '08:30', endTime: '10:00', date: '2026-11-09' }),
        makeOccurrence({ id: 'other-week', date: '2026-11-16' }),
      ],
      '2026-11-09',
    );

    expect(standardWeek).toHaveLength(5);
    expect(standardWeek[0].classes.map((item) => item.id)).toEqual(['early', 'late']);
    expect(standardWeek[0].fullDateLabel).toBe('Poniedziałek, 9 listopada');
    expect(standardWeek[2].fullDateLabel).toBe('Środa, 11 listopada');

    const weekendWeek = mapOccurrencesToWeekDays(
      [makeOccurrence({ id: 'sat-1', date: '2026-11-14', weekday: 6 })],
      '2026-11-09',
    );
    expect(weekendWeek).toHaveLength(6);
    expect(weekendWeek[5].id).toBe('sat');
    expect(weekendWeek[5].classes).toHaveLength(1);
  });

  test('maps MyPlanResponse and LecturerPlanResponse', () => {
    const myPlan = mapMyPlanResponse(makeMyPlanResponse(), { weekMonday: '2026-11-09' });
    expect(myPlan.groupsLabel).toBe('Z Twoich grup: GL1 · lab L3');
    expect(myPlan.weekMonday).toBe('2026-11-09');
    expect(myPlan.days[0].hasNoticeDot).toBe(true);
    expect(myPlan.days[0].classes[1].seriesId).toBe('series-2');

    const lecturerResponse: LecturerPlanResponse = {
      lecturerId: 'lect-1',
      displayName: 'dr Anna Nowak',
      planVersion: 4,
      planHash: 'sha256:hash-4',
      updatedAt: '2026-12-07T09:30:00.000Z',
      occurrences: [makeOccurrence({ id: 'occ-lect', date: '2026-12-07', lecturerName: 'dr Anna Nowak' })],
    };
    const lecturerPlan = mapLecturerPlanResponse(lecturerResponse, { today: '2026-12-07' });
    expect(lecturerPlan.weekMonday).toBe('2026-12-07');
    expect(lecturerPlan.displayName).toBe('dr Anna Nowak');
    expect(lecturerPlan.days[0].classes[0].id).toBe('occ-lect');

    expect(deriveLecturerCalendar([])).toEqual(WINTER_SEMESTER_2026);
    expect(deriveLecturerCalendar(lecturerResponse.occurrences)).toEqual(WINTER_SEMESTER_2026);

    const summerPlan = mapLecturerPlanResponse(
      {
        ...lecturerResponse,
        updatedAt: '2027-03-01T09:00:00.000Z',
        occurrences: [
          makeOccurrence({ id: 'sum-1', date: '2027-03-03', lecturerName: 'dr Anna Nowak' }),
          makeOccurrence({ id: 'sum-2', date: '2027-06-15', lecturerName: 'dr Anna Nowak' }),
        ],
      },
      { today: '2027-03-01' },
    );
    expect(summerPlan.calendar).toEqual({
      start: '2027-03-01',
      end: '2027-06-20',
      weekAMonday: '2027-03-01',
      daysOff: [],
    });
    expect(summerPlan.weekMonday).toBe('2027-03-01');
    expect(summerPlan.days[2].classes[0].id).toBe('sum-1');
  });
});

describe('personalization overlay (AC3)', () => {
  const addedOtherGroup: FieldClass = {
    id: 'field-gl2-l5',
    dayId: 'tue-10',
    startTime: '10:15',
    endTime: '11:45',
    kind: 'lab',
    title: 'Hurtownie danych',
    room: 's. 2.14',
    roomCode: '2.14',
    lecturer: 'dr Anna Nowak',
    groupLabel: 'GL2 · L5',
    deanGroups: ['GL2'],
    mine: false,
  };

  test('overlays added classes, hidden classes by id or seriesId, and tabs without mutating the official plan', () => {
    const official = mapMyPlanResponse(makeMyPlanResponse(), { weekMonday: '2026-11-09' }).days;
    Object.freeze(official);
    for (const day of official) {
      Object.freeze(day);
      Object.freeze(day.classes);
    }

    const personalization: UserPlanPersonalization = {
      addedClasses: [addedOtherGroup],
      tabs: [{ id: 'tab-1', label: 'GL2', filters: { ...EMPTY_FILTERS, group: 'GL2' }, autoAdd: false }],
      hiddenClassIds: ['series-2'],
    };

    const result = applyPersonalizationOverlay({
      days: official,
      personalization,
      fieldClasses: [{ ...addedOtherGroup, room: 's. 3.10', roomCode: '3.10' }],
      serverHiddenSeriesIds: ['series-server-hidden'],
    });

    expect(result.days[0].classes.map((item) => item.id)).toEqual(['occ-1']);
    expect(result.unfilteredDays[0].classes.map((item) => item.id)).toEqual(['occ-1', 'occ-2']);
    expect(result.days[1].classes.map((item) => item.id)).toEqual(['field-gl2-l5']);
    expect(result.days[1].classes[0].room).toBe('s. 3.10');
    expect(result.effectiveHiddenIds).toEqual(['series-2', 'series-server-hidden']);
    expect(result.tabs).toEqual(personalization.tabs);

    expect(official[0].classes).toHaveLength(2);
    expect(official[1].classes).toHaveLength(0);
  });

  test('avoids duplicating an added class when it is already part of the reloaded official plan', () => {
    const official = mapOccurrencesToWeekDays(
      [makeOccurrence({ id: 'occ-same', seriesId: 'field-gl2-l5', date: '2026-11-10', weekday: 2 })],
      '2026-11-09',
    );
    const result = applyPersonalizationOverlay({
      days: official,
      personalization: { addedClasses: [addedOtherGroup], tabs: [] },
    });

    expect(result.days[1].classes).toHaveLength(1);
    expect(result.days[1].classes[0].id).toBe('occ-same');
  });

  test('matches hidden classes by both id and seriesId and feeds dayContent accurately', () => {
    const mapped = mapMyPlanResponse(makeMyPlanResponse(), { weekMonday: '2026-11-09' });
    const monday = mapped.days[0];
    const hidden = ['occ-1', 'series-2'];

    expect(isClassHidden(monday.classes[0], hidden)).toBe(true);
    expect(isClassHidden(monday.classes[1], hidden)).toBe(true);
    expect(
      dayContent({
        day: monday,
        tab: 'main',
        hiddenIds: hiddenIdsForDay(monday, hidden),
        calendar: mapped.calendar,
      }),
    ).toEqual({
      kind: 'empty',
      title: 'Wszystkie zajęcia tego dnia ukryte',
      description: 'Ukryte zajęcia przywrócisz przyciskiem „Przywróć”.',
    });
  });
});

describe('repository view and stale state derivation', () => {
  test('prefers lastSyncedAt over savedAt for OfflineBanner timestamp', () => {
    expect(
      resolveBannerTimestamp({
        lastSyncedAt: '2026-12-07T10:15:00.000Z',
        savedAt: '2026-12-07T08:00:00.000Z',
      }),
    ).toBe('2026-12-07T10:15:00.000Z');
    expect(resolveBannerTimestamp({ lastSyncedAt: null, savedAt: '2026-12-07T08:00:00.000Z' })).toBe(
      '2026-12-07T08:00:00.000Z',
    );
    expect(resolveBannerTimestamp({ lastSyncedAt: null, savedAt: null })).toBeNull();
  });

  test('detects outdated local plan version or hash', () => {
    expect(
      isPlanVersionOutdated({ planVersion: 3, planHash: 'sha256:a' }, { planVersion: 4, planHash: 'sha256:b' }),
    ).toBe(true);
    expect(
      isPlanVersionOutdated({ planVersion: 4, planHash: 'sha256:a' }, { planVersion: 4, planHash: 'sha256:a' }),
    ).toBe(false);
    expect(isPlanVersionOutdated(null, { planVersion: 1, planHash: 'sha256:a' })).toBe(true);
    expect(isPlanVersionOutdated({ planVersion: 1, planHash: 'sha256:a' }, null)).toBe(false);
  });

  test('derives offline, stale mismatch, retry, and error-code repository states', () => {
    const offlineMatched = derivePlanRepositoryState({
      sync: 'failed',
      fromOffline: true,
      savedAt: '2026-12-07T08:00:00.000Z',
      lastSyncedAt: '2026-12-07T09:00:00.000Z',
      isOffline: true,
      localPlanVersion: 4,
      localPlanHash: 'sha256:v4',
    });
    expect(offlineMatched.viewState).toBe('offline');
    expect(offlineMatched.bannerTimestamp).toBe('2026-12-07T09:00:00.000Z');
    expect(offlineMatched.isStale).toBe(false);
    expect(offlineMatched.staleReason).toBeNull();

    const offlineMismatched = derivePlanRepositoryState({
      sync: 'failed',
      fromOffline: true,
      savedAt: '2026-12-07T08:00:00.000Z',
      lastSyncedAt: '2026-12-07T09:00:00.000Z',
      isOffline: true,
      localPlanVersion: 4,
      localPlanHash: 'sha256:v4',
      remotePlanVersion: 5,
      remotePlanHash: 'sha256:v5',
    });
    expect(offlineMismatched.viewState).toBe('offline');
    expect(offlineMismatched.isStale).toBe(true);
    expect(offlineMismatched.staleReason).toBe('version-mismatch');

    const backOnlineFromOffline = derivePlanRepositoryState({
      sync: 'failed',
      fromOffline: true,
      savedAt: '2026-12-07T08:00:00.000Z',
      isOffline: false,
    });
    expect(backOnlineFromOffline.effectiveSync).toBe('loading');
    expect(backOnlineFromOffline.viewState).toBe('ready');

    const groupsMissing = derivePlanRepositoryState({
      sync: 'failed',
      savedAt: null,
      isOffline: false,
      errorCode: 'groups-not-chosen',
    });
    expect(groupsMissing.needsGroupChoice).toBe(true);
    expect(groupsMissing.lecturerNotLinked).toBe(false);
  });
});
