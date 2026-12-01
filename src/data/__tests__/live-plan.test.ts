import { describe, expect, test } from '@jest/globals';

import { startLivePlan, updateLivePlan } from '@/data/live-plan';
import { SCHEDULE_DAYS, type ScheduleDay } from '@/data/mock-schedule';
import { WINTER_SEMESTER_2026 } from '@/data/mock-semester';

const calendar = WINTER_SEMESTER_2026;
const start = startLivePlan(calendar, SCHEDULE_DAYS, '2026-12-01');

const room = (days: ScheduleDay[], classId: string) =>
  days.flatMap((day) => day.classes).find((item) => item.id === classId)?.room;

describe('live plan', () => {
  test('starts on the current week', () => {
    expect(start.today).toBe('2026-12-01');
    expect(start.weekMonday).toBe('2026-11-30');
    expect(start.days[0].date).toBe('2026-11-30');
    expect(start.series).toBe(SCHEDULE_DAYS);
  });

  test('a change for one date stays in the live week', () => {
    const next = updateLivePlan(start, { type: 'change', notice: { classId: 'mon-2', kind: 'room', scope: 'occurrence', room: '3.12' } }, calendar);

    expect(room(next.days, 'mon-2')).toBe('s. 3.12');
    expect(room(next.series, 'mon-2')).toBe('s. 2.14');
  });

  test('a change for the whole series also changes the series', () => {
    const next = updateLivePlan(start, { type: 'change', notice: { classId: 'mon-2', kind: 'room', scope: 'series', room: '3.12' } }, calendar);

    expect(room(next.days, 'mon-2')).toBe('s. 3.12');
    expect(room(next.series, 'mon-2')).toBe('s. 3.12');
  });

  test('a Teams link goes to the live week and the series', () => {
    const next = updateLivePlan(start, { type: 'teams', classId: 'mon-4', url: 'https://teams.microsoft.com/l/x' }, calendar);
    const link = (days: ScheduleDay[]) => days.flatMap((day) => day.classes).find((item) => item.id === 'mon-4')?.teamsUrl;

    expect(link(next.days)).toBe('https://teams.microsoft.com/l/x');
    expect(link(next.series)).toBe('https://teams.microsoft.com/l/x');
  });

  test('coming back on the same day changes nothing', () => {
    expect(updateLivePlan(start, { type: 'resume', today: '2026-12-01' }, calendar)).toBe(start);
  });

  test('coming back later in the same week keeps the week and its changes', () => {
    const changed = updateLivePlan(start, { type: 'change', notice: { classId: 'mon-2', kind: 'room', scope: 'occurrence', room: '3.12' } }, calendar);
    const next = updateLivePlan(changed, { type: 'resume', today: '2026-12-03' }, calendar);

    expect(next.today).toBe('2026-12-03');
    expect(next.days).toBe(changed.days);
  });

  test('coming back in a new week moves the live week and keeps only series changes', () => {
    const once = updateLivePlan(start, { type: 'change', notice: { classId: 'mon-2', kind: 'room', scope: 'occurrence', room: '3.12' } }, calendar);
    const both = updateLivePlan(once, { type: 'change', notice: { classId: 'thu-2', kind: 'room', scope: 'series', room: '1.01' } }, calendar);
    const next = updateLivePlan(both, { type: 'resume', today: '2026-12-07' }, calendar);

    expect(next.weekMonday).toBe('2026-12-07');
    expect(next.days[0].date).toBe('2026-12-07');
    expect(room(next.days, 'mon-2')).toBe('s. 2.14');
    expect(room(next.days, 'thu-2')).toBe('s. 1.01');
  });
});
