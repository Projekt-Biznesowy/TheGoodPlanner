import { describe, expect, test } from '@jest/globals';

import { SCHEDULE_DAYS, type ScheduleClassItem, type ScheduleDay } from '@/data/mock-schedule';
import { WINTER_SEMESTER_2026 } from '@/data/mock-semester';
import { browsedWeek, classMeta, datedWeek, runningClass, runningMeta, seriesWeek, weekLabel } from '@/data/plan-week';

const calendar = WINTER_SEMESTER_2026;

const classIds = (days: ScheduleDay[]) => days.flatMap((day) => day.classes.map((item) => item.id));

function patchClass(days: ScheduleDay[], classId: string, patch: Partial<ScheduleClassItem>): ScheduleDay[] {
  return days.map((day) => ({
    ...day,
    classes: day.classes.map((item) => (item.id === classId ? { ...item, ...patch } : item)),
  }));
}

describe('week label', () => {
  test('a week inside one month names the month once', () => {
    expect(weekLabel(calendar, '2026-11-09')).toBe('9–13 listopada · tydzień A');
  });

  test('a week across two months names both', () => {
    expect(weekLabel(calendar, '2026-11-30')).toBe('30 listopada – 4 grudnia · tydzień B');
  });

  test('a week across the new year', () => {
    expect(weekLabel(calendar, '2026-12-28')).toBe('28 grudnia – 1 stycznia · tydzień B');
  });
});

describe('live week', () => {
  const week = datedWeek(SCHEDULE_DAYS, calendar, '2026-11-30');

  test('days move to the dates of the week', () => {
    expect(week.map((day) => day.date)).toEqual(['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04']);
    expect(week.map((day) => day.dayNumber)).toEqual(['30', '1', '2', '3', '4']);
    expect(week[0].fullDateLabel).toBe('Poniedziałek, 30 listopada');
    expect(week[4].fullDateLabel).toBe('Piątek, 4 grudnia');
    expect(week.map((day) => day.id)).toEqual(SCHEDULE_DAYS.map((day) => day.id));
  });

  test('a week A class is left out of a week B', () => {
    expect(classIds(week)).not.toContain('fri-2');
    expect(classIds(datedWeek(SCHEDULE_DAYS, calendar, '2026-11-09'))).toContain('fri-2');
  });

  test('lecturer changes stay in the live week', () => {
    const monday = week[0].classes.find((item) => item.id === 'mon-2');
    expect(monday?.changeNotice).toBe('Sala zmieniona: 1.05 → 2.14');
  });

  test('days before the semester start have no classes', () => {
    const first = datedWeek(SCHEDULE_DAYS, calendar, '2026-09-28');

    expect(first.slice(0, 3).every((day) => day.classes.length === 0)).toBe(true);
    expect(first[3].classes.length).toBeGreaterThan(0);
  });
});

describe('other weeks', () => {
  test('a week from the series has no one-time changes', () => {
    const extra: ScheduleClassItem = {
      id: 'extra-1',
      startTime: '16:00',
      endTime: '17:30',
      kind: 'lab',
      title: 'Bazy danych',
      room: 's. 2.14',
      lecturer: 'dr Anna Nowak',
      changeKind: 'extra',
    };
    const live = SCHEDULE_DAYS.map((day) => (day.id === 'thu-12' ? { ...day, classes: [...day.classes, extra] } : day));
    const week = seriesWeek(SCHEDULE_DAYS, live, calendar, '2026-12-07');
    const items = week.flatMap((day) => day.classes);

    expect(week[0].date).toBe('2026-12-07');
    expect(classIds(week)).toContain('fri-2');
    expect(classIds(week)).not.toContain('extra-1');
    expect(items.some((item) => item.changeKind || item.changeNotice || item.cancelled)).toBe(false);
    expect(week.some((day) => day.hasNoticeDot)).toBe(false);
  });

  test('a Teams link saved in the live week shows in every week', () => {
    const live = patchClass(SCHEDULE_DAYS, 'mon-4', { teamsUrl: 'https://teams.microsoft.com/l/meetup-join/abc' });
    const week = seriesWeek(SCHEDULE_DAYS, live, calendar, '2026-12-07');

    expect(week[0].classes.find((item) => item.id === 'mon-4')?.teamsUrl).toBe('https://teams.microsoft.com/l/meetup-join/abc');
  });
});

describe('class running now', () => {
  const tuesday = datedWeek(SCHEDULE_DAYS, calendar, '2026-11-30')[1];

  test('a class that has just started', () => {
    const running = runningClass(tuesday, 10 * 60, calendar);

    expect(running?.item.id).toBe('tue-2');
    expect(running?.remainingMinutes).toBe(90);
    expect(running?.progress).toBe(0);
  });

  test('a class in progress', () => {
    const running = runningClass(tuesday, 10 * 60 + 30, calendar);

    expect(running?.remainingMinutes).toBe(60);
    expect(running?.progress).toBeCloseTo(1 / 3);
  });

  test('no class at its end time', () => {
    expect(runningClass(tuesday, 11 * 60 + 30, calendar)).toBeNull();
  });

  test('no class runs on a day off', () => {
    const breakTuesday = datedWeek(SCHEDULE_DAYS, calendar, '2027-01-04')[1];

    expect(breakTuesday.date).toBe('2027-01-05');
    expect(runningClass(breakTuesday, 10 * 60 + 30, calendar)).toBeNull();
  });

  test('a cancelled class is not running', () => {
    const cancelled = { ...tuesday, classes: tuesday.classes.map((item) => ({ ...item, cancelled: true })) };
    expect(runningClass(cancelled, 10 * 60 + 30, calendar)).toBeNull();
  });
});

describe('browsed week', () => {
  const live = datedWeek(patchClass(SCHEDULE_DAYS, 'mon-2', { room: 's. 3.12' }), calendar, '2026-11-30');
  const series = patchClass(SCHEDULE_DAYS, 'mon-3', { cancelled: true, room: 's. 9.99' });
  const pick = (monday: string) =>
    browsedWeek({ live, base: SCHEDULE_DAYS, series, calendar, liveMonday: '2026-11-30', monday });

  test('the live week is the live plan', () => {
    expect(pick('2026-11-30')).toBe(live);
  });

  test('a later week takes the series and leaves out a cancelled series', () => {
    expect(pick('2026-12-07')[0].date).toBe('2026-12-07');
    expect(classIds(pick('2026-12-07'))).not.toContain('mon-3');
  });

  test('an earlier week keeps the series from before the change', () => {
    expect(classIds(pick('2026-11-23'))).toContain('mon-3');
  });

  test('9.11 shows the holiday on Wednesday', () => {
    expect(pick('2026-11-09')[2].date).toBe('2026-11-11');
  });
});

describe('classMeta', () => {
  const demo = SCHEDULE_DAYS[0].classes[1];

  test('the demo plan keeps its card text', () => {
    expect(classMeta(demo)).toBe('s. 2.14 · dr Anna Nowak');
    expect(classMeta({ ...demo, groupLabel: 'GL2 · L5' })).toBe('s. 2.14 · GL2 · L5 · dr Anna Nowak');
  });

  test('a note from the plan file comes last and an empty lecturer is left out', () => {
    expect(classMeta({ ...demo, room: 's. 1/15', lecturer: 'Ból Marcin', note: 'co 2 tygodnie' })).toBe(
      's. 1/15 · Ból Marcin · co 2 tygodnie',
    );
    expect(classMeta({ ...demo, room: 's. S2', lecturer: '' })).toBe('s. S2');
  });
});

describe('runningMeta', () => {
  const demo = SCHEDULE_DAYS[0].classes[1];

  test('room, lecturer and time of the class running now', () => {
    expect(runningMeta(demo)).toBe('s. 2.14 · dr Anna Nowak · 10:15–11:45');
  });

  test('a class without a lecturer has no empty part', () => {
    expect(runningMeta({ ...demo, lecturer: '' })).toBe('s. 2.14 · 10:15–11:45');
  });
});
