import { describe, expect, test } from '@jest/globals';

import { SCHEDULE_DAYS, type ScheduleDay } from '@/data/mock-schedule';
import { applyChange, toMinutes } from '@/data/schedule-changes';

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
