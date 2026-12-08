import { describe, expect, test } from '@jest/globals';

import { SCHEDULE_DAYS } from '@/data/mock-schedule';
import { WINTER_SEMESTER_2026 } from '@/data/mock-semester';
import {
  addDays,
  currentWeekMonday,
  dayOffLabel,
  localIsoDate,
  meetsOn,
  mondayOf,
  semesterDates,
  semesterMondays,
  weekdayIndex,
  weekParity,
} from '@/data/semester';

const calendar = WINTER_SEMESTER_2026;

describe('dates', () => {
  test('adding days crosses the year', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  });

  test('weekdays count from Monday', () => {
    expect(weekdayIndex('2026-11-09')).toBe(0);
    expect(weekdayIndex('2026-11-13')).toBe(4);
  });
});

describe('days off', () => {
  test('a holiday and the whole Christmas break are days off', () => {
    expect(dayOffLabel(calendar, '2026-11-11')).toBe('Święto Niepodległości');
    expect(dayOffLabel(calendar, '2026-12-23')).toBe('Przerwa świąteczna');
    expect(dayOffLabel(calendar, '2027-01-06')).toBe('Przerwa świąteczna');
    expect(dayOffLabel(calendar, '2026-11-12')).toBeNull();
  });
});

describe('weekParity', () => {
  test('weeks alternate from the week A Monday in both directions', () => {
    expect(weekParity(calendar, '2026-11-09')).toBe('A');
    expect(weekParity(calendar, '2026-11-13')).toBe('A');
    expect(weekParity(calendar, '2026-11-23')).toBe('A');
    expect(weekParity(calendar, '2026-11-16')).toBe('B');
    expect(weekParity(calendar, '2026-11-02')).toBe('B');
    expect(weekParity(calendar, '2026-10-05')).toBe('B');
  });
});

describe('semesterDates', () => {
  test('lists every Monday of the semester', () => {
    const mondays = semesterDates(calendar, 0);
    expect(mondays[0]).toBe('2026-10-05');
    expect(mondays[mondays.length - 1]).toBe('2027-01-25');
    expect(mondays).toHaveLength(17);
  });

  test('a weekday that falls on the first day starts on it', () => {
    expect(semesterDates(calendar, 3)[0]).toBe('2026-10-01');
  });
});

describe('demo plan', () => {
  test('the shown week has dates and the team project meets in week A', () => {
    expect(SCHEDULE_DAYS.map((day) => day.date)).toEqual([
      '2026-11-09',
      '2026-11-10',
      '2026-11-11',
      '2026-11-12',
      '2026-11-13',
    ]);
    const friday = SCHEDULE_DAYS.find((day) => day.id === 'fri-13');
    expect(friday?.classes.find((item) => item.title === 'Projekt zespołowy')?.recurrence).toBe('weekA');
  });
});

describe('current week', () => {
  test('the Monday of a date', () => {
    expect(mondayOf('2026-12-01')).toBe('2026-11-30');
    expect(mondayOf('2026-11-30')).toBe('2026-11-30');
  });

  test('a weekday shows its own week and a weekend the next one', () => {
    expect(currentWeekMonday(calendar, '2026-12-01')).toBe('2026-11-30');
    expect(currentWeekMonday(calendar, '2026-12-05')).toBe('2026-12-07');
    expect(currentWeekMonday(calendar, '2026-12-06')).toBe('2026-12-07');
  });

  test('a date outside the semester shows its first or last week', () => {
    expect(currentWeekMonday(calendar, '2026-09-15')).toBe('2026-09-28');
    expect(currentWeekMonday(calendar, '2027-02-10')).toBe('2027-01-25');
  });

  test('the semester has 18 weeks from 28.09 to 25.01', () => {
    const mondays = semesterMondays(calendar);

    expect(mondays).toHaveLength(18);
    expect(mondays[0]).toBe('2026-09-28');
    expect(mondays[17]).toBe('2027-01-25');
  });

  test('today is the device date, not the UTC one', () => {
    expect(localIsoDate(new Date(2026, 11, 1, 0, 30))).toBe('2026-12-01');
    expect(localIsoDate(new Date(2026, 11, 1, 23, 50))).toBe('2026-12-01');
  });

  test('a week A class meets only in week A', () => {
    expect(meetsOn(calendar, { recurrence: 'weekA' }, '2026-11-13')).toBe(true);
    expect(meetsOn(calendar, { recurrence: 'weekA' }, '2026-11-20')).toBe(false);
    expect(meetsOn(calendar, { recurrence: 'weekB' }, '2026-11-20')).toBe(true);
    expect(meetsOn(calendar, {}, '2026-11-20')).toBe(true);
  });
});

describe('meetsOn with the date rules of the plan file', () => {
  test('week A from 28.09 and week B from 5.10, as the INF plan legend says', () => {
    expect(weekParity(calendar, '2026-09-28')).toBe('A');
    expect(weekParity(calendar, '2026-10-05')).toBe('B');
  });

  test('a class on listed dates meets only on them', () => {
    const item = { dates: { only: ['2026-11-12', '2026-11-19'] } };
    expect(meetsOn(calendar, item, '2026-11-12')).toBe(true);
    expect(meetsOn(calendar, item, '2026-11-26')).toBe(false);
  });

  test('a class without some dates skips them, also in its own week B', () => {
    const item = { recurrence: 'weekB' as const, dates: { except: ['2026-10-20'] } };
    expect(meetsOn(calendar, item, '2026-10-20')).toBe(false);
    expect(meetsOn(calendar, item, '2026-11-03')).toBe(true);
    expect(meetsOn(calendar, item, '2026-11-10')).toBe(false);
  });

  test('a first-half class ends and a second-half class starts with the week of 30.11', () => {
    expect(meetsOn(calendar, { dates: { until: '2026-11-29' } }, '2026-11-27')).toBe(true);
    expect(meetsOn(calendar, { dates: { until: '2026-11-29' } }, '2026-12-01')).toBe(false);
    expect(meetsOn(calendar, { dates: { from: '2026-11-30' } }, '2026-11-27')).toBe(false);
    expect(meetsOn(calendar, { dates: { from: '2026-11-30' } }, '2026-12-01')).toBe(true);
  });

  test('an every-other-week class meets from its first week, then every second week', () => {
    const item = { dates: { everyOtherWeekFrom: '2026-10-05' } };
    expect(meetsOn(calendar, item, '2026-10-05')).toBe(true);
    expect(meetsOn(calendar, item, '2026-10-14')).toBe(false);
    expect(meetsOn(calendar, item, '2026-10-21')).toBe(true);
    expect(meetsOn(calendar, item, '2026-09-30')).toBe(false);
  });
});
