import { describe, expect, test } from '@jest/globals';

import { SCHEDULE_DAYS } from '@/data/mock-schedule';
import { WINTER_SEMESTER_2026 } from '@/data/mock-semester';
import { addDays, dayOffLabel, semesterDates, weekdayIndex, weekParity } from '@/data/semester';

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
