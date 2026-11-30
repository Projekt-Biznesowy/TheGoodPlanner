import { describe, expect, test } from '@jest/globals';

import { LECTURER_CLASSES, LECTURER_LATER } from '@/data/mock-lecturer';
import { SCHEDULE_DAYS, type ScheduleDay } from '@/data/mock-schedule';
import { applyChange, findClassTeamsUrl, setTeamsUrl, toMinutes } from '@/data/schedule-changes';

const clone = (days: ScheduleDay[]): ScheduleDay[] => JSON.parse(JSON.stringify(days));
const day = (days: ScheduleDay[], id: string) => days.find((d) => d.id === id)!;
const item = (days: ScheduleDay[], dayId: string, classId: string) =>
  day(days, dayId).classes.find((c) => c.id === classId);

describe('toMinutes', () => {
  test('parses H:MM without a leading zero', () => {
    expect(toMinutes('8:30')).toBe(510);
    expect(toMinutes('12:15')).toBe(735);
  });
});

describe('applyChange', () => {
  test('room change updates the room and adds the "Sala zmieniona" notice', () => {
    const result = applyChange(SCHEDULE_DAYS, { classId: 'mon-2', kind: 'room', scope: 'occurrence', room: '3.12' });
    const changed = item(result, 'mon-9', 'mon-2')!;
    expect(changed.room).toBe('s. 3.12');
    expect(changed.changeNotice).toBe('Sala zmieniona: 2.14 → 3.12');
    expect(changed.changeKind).toBe('room');
  });

  test('moving a class keeps its duration and sorts the target day', () => {
    const result = applyChange(SCHEDULE_DAYS, {
      classId: 'mon-2',
      kind: 'time',
      scope: 'occurrence',
      dayId: 'thu-12',
      startTime: '12:15',
    });
    expect(item(result, 'mon-9', 'mon-2')).toBeUndefined();
    const moved = item(result, 'thu-12', 'mon-2')!;
    expect(moved.startTime).toBe('12:15');
    expect(moved.endTime).toBe('13:45');
    expect(moved.changeNotice).toBe('Przeniesione z 10:15');
    expect(moved.changeKind).toBe('time');
    const starts = day(result, 'thu-12').classes.map((c) => toMinutes(c.startTime));
    expect(starts).toEqual([...starts].sort((a, b) => a - b));
  });

  test('cancelling a class keeps it in the plan, crossed out', () => {
    const result = applyChange(SCHEDULE_DAYS, { classId: 'mon-2', kind: 'cancellation', scope: 'occurrence' });
    const cancelled = item(result, 'mon-9', 'mon-2')!;
    expect(cancelled.cancelled).toBe(true);
    expect(cancelled.changeNotice).toBe('Odwołane przez prowadzącego');
    expect(cancelled.changeKind).toBe('cancellation');
  });

  test('an extra class is added to the target day and the original stays', () => {
    const result = applyChange(SCHEDULE_DAYS, {
      classId: 'mon-2',
      kind: 'extra',
      scope: 'occurrence',
      dayId: 'thu-12',
      startTime: '12:15',
      room: '3.12',
    });
    expect(item(result, 'mon-9', 'mon-2')).toEqual(item(SCHEDULE_DAYS, 'mon-9', 'mon-2'));
    const extra = day(result, 'thu-12').classes.find((c) => c.changeKind === 'extra')!;
    const source = item(SCHEDULE_DAYS, 'mon-9', 'mon-2')!;
    expect(extra.title).toBe(source.title);
    expect(extra.kind).toBe(source.kind);
    expect(extra.room).toBe('s. 3.12');
    expect(extra.startTime).toBe('12:15');
    expect(extra.changeNotice).toBe('Zajęcia dodatkowe');
  });

  test('a class outside the student plan leaves the plan unchanged', () => {
    const result = applyChange(SCHEDULE_DAYS, { classId: 'lect-gl7', kind: 'room', scope: 'occurrence', room: '3.12' });
    expect(result).toEqual(SCHEDULE_DAYS);
  });

  test('does not mutate its input', () => {
    const before = clone(SCHEDULE_DAYS);
    applyChange(SCHEDULE_DAYS, { classId: 'mon-2', kind: 'time', scope: 'series', dayId: 'thu-12', startTime: '12:15' });
    applyChange(SCHEDULE_DAYS, { classId: 'mon-2', kind: 'cancellation', scope: 'occurrence' });
    expect(SCHEDULE_DAYS).toEqual(before);
  });
});

describe('findClassTeamsUrl', () => {
  test('returns undefined when the class has no Teams link or does not exist', () => {
    expect(findClassTeamsUrl(SCHEDULE_DAYS, 'mon-4')).toBeUndefined();
    expect(findClassTeamsUrl(SCHEDULE_DAYS, 'missing-class')).toBeUndefined();
  });

  test('returns the saved URL after setTeamsUrl updates the linked remote class', () => {
    const url = 'https://teams.microsoft.com/l/meetup-join/19%3ameeting/0';
    const updated = setTeamsUrl(SCHEDULE_DAYS, 'mon-4', url);
    expect(findClassTeamsUrl(updated, 'mon-4')).toBe(url);
  });
});

describe('setTeamsUrl', () => {
  test('saves a Teams link on the linked remote class while keeping remote and other fields', () => {
    const lecturerPlanItem = LECTURER_LATER.find((entry) => entry.id === 'later-hd')!;
    const lecturerClass = LECTURER_CLASSES.find((entry) => entry.id === 'lect-hd')!;
    expect(lecturerPlanItem.studentClassId).toBe('mon-4');
    expect(lecturerClass.studentClassId).toBe('mon-4');

    const url = 'https://teams.microsoft.com/l/meetup-join/hd-wyk/0';
    const updated = setTeamsUrl(SCHEDULE_DAYS, lecturerPlanItem.studentClassId!, url);
    const remoteClass = item(updated, 'mon-9', 'mon-4')!;
    expect(remoteClass.remote).toBe(true);
    expect(remoteClass.teamsUrl).toBe(url);
    expect(remoteClass.title).toBe('Hurtownie danych');
    expect(remoteClass.lecturer).toBe('dr Anna Nowak');
  });

  test('replaces an existing Teams link when edited', () => {
    const first = setTeamsUrl(SCHEDULE_DAYS, 'mon-4', 'https://teams.microsoft.com/l/meetup-join/first/0');
    const second = setTeamsUrl(first, 'mon-4', 'https://teams.microsoft.com/l/meetup-join/second/0');
    expect(findClassTeamsUrl(second, 'mon-4')).toBe('https://teams.microsoft.com/l/meetup-join/second/0');
  });

  test('trims surrounding whitespace and clears to undefined on blank string', () => {
    const saved = setTeamsUrl(SCHEDULE_DAYS, 'mon-4', '  https://teams.microsoft.com/meet/123  ');
    expect(findClassTeamsUrl(saved, 'mon-4')).toBe('https://teams.microsoft.com/meet/123');
    const cleared = setTeamsUrl(saved, 'mon-4', '   ');
    expect(findClassTeamsUrl(cleared, 'mon-4')).toBeUndefined();
  });

  test('returns days unchanged for an unknown classId or when the URL is already identical', () => {
    expect(setTeamsUrl(SCHEDULE_DAYS, 'unknown-id', 'https://teams.microsoft.com/meet/123')).toBe(SCHEDULE_DAYS);
    const url = 'https://teams.microsoft.com/meet/123';
    const saved = setTeamsUrl(SCHEDULE_DAYS, 'mon-4', url);
    expect(setTeamsUrl(saved, 'mon-4', url)).toBe(saved);
  });

  test('does not mutate its input', () => {
    const before = clone(SCHEDULE_DAYS);
    setTeamsUrl(SCHEDULE_DAYS, 'mon-4', 'https://teams.microsoft.com/meet/123');
    expect(SCHEDULE_DAYS).toEqual(before);
  });
});
