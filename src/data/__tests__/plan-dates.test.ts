import { describe, expect, test } from '@jest/globals';

import { MOCK_PLAN_CLASSES } from '@/data/mock-plan-classes';
import { WINTER_SEMESTER_2026 } from '@/data/mock-semester';
import { readWeekMarker } from '@/data/plan-dates';

const read = (text: string | null) => readWeekMarker(text, WINTER_SEMESTER_2026);

describe('readWeekMarker', () => {
  test('every week, week A and week B', () => {
    expect(read('co tydz.')).toEqual({ recurrence: 'weekly' });
    expect(read(null)).toEqual({ recurrence: 'weekly' });
    expect(read('A')).toEqual({ recurrence: 'weekA' });
    expect(read('B')).toEqual({ recurrence: 'weekB' });
  });

  test('dates left out, with the year of the semester they fall in', () => {
    expect(read('B; bez 13.10, 20.10')).toEqual({
      recurrence: 'weekB',
      dates: { except: ['2026-10-13', '2026-10-20'] },
    });
    expect(read('bez 07.10, 14.10, 13.01, 20.01, 27.01, 28.01, 02.02')).toEqual({
      recurrence: 'weekly',
      dates: { except: ['2026-10-07', '2026-10-14', '2027-01-13', '2027-01-20', '2027-01-27', '2027-01-28', '2027-02-02'] },
    });
  });

  test('listed dates only, with or without the year', () => {
    expect(read('12.11, 19.11, 26.11, 03.12, 10.12, 07.01, 14.01, 21.01')).toEqual({
      recurrence: 'weekly',
      dates: {
        only: ['2026-11-12', '2026-11-19', '2026-11-26', '2026-12-03', '2026-12-10', '2027-01-07', '2027-01-14', '2027-01-21'],
      },
    });
    expect(read('19.01.2027')).toEqual({ recurrence: 'weekly', dates: { only: ['2027-01-19'] } });
    expect(read('05.10.2026')).toEqual({ recurrence: 'weekly', dates: { only: ['2026-10-05'] } });
  });

  test('halves of the semester split at the week of 30.11, with a note on the card', () => {
    expect(read('I połowa')).toEqual({ recurrence: 'weekly', dates: { until: '2026-11-29' }, note: 'I połowa semestru' });
    expect(read('II połowa')).toEqual({ recurrence: 'weekly', dates: { from: '2026-11-30' }, note: 'II połowa semestru' });
    expect(read('II połowa semestru: 7 tyg. 2h, 1 tydz. 1 h')).toEqual({
      recurrence: 'weekly',
      dates: { from: '2026-11-30' },
      note: 'II połowa semestru: 7 tyg. 2h, 1 tydz. 1 h',
    });
  });

  test('every other week from a date', () => {
    expect(read('co 2 tygodnie od 5.10')).toEqual({
      recurrence: 'weekly',
      dates: { everyOtherWeekFrom: '2026-10-05' },
      note: 'co 2 tygodnie',
    });
  });

  test('a marker without a rule meets every week and shows the marker on the card', () => {
    for (const text of ['co 2 tygodnie', 'zamiennie', 'zamienie', 'raz w miesiącu']) {
      expect(read(text)).toEqual({ recurrence: 'weekly', note: text });
    }
  });

  test('every marker in the plan files is read as a rule; only three stay notes', () => {
    const markers = new Set(
      Object.values(MOCK_PLAN_CLASSES)
        .flat()
        .map((item) => item.week),
    );
    const notesOnly = [...markers].filter((text) => {
      const marker = read(text);
      return marker.recurrence === 'weekly' && !marker.dates && marker.note !== undefined;
    });
    expect(markers.size).toBe(55);
    expect(notesOnly.sort()).toEqual(['co 2 tygodnie', 'zamienie', 'zamiennie']);
  });
});

describe('other calendars', () => {
  const summer = { ...WINTER_SEMESTER_2026, start: '2027-02-22', end: '2027-06-20', weekAMonday: '2027-02-22', daysOff: [] };

  test('dates of a summer semester fall in its own year', () => {
    expect(readWeekMarker('bez 10.03, 05.05', summer)).toEqual({
      recurrence: 'weekly',
      dates: { except: ['2027-03-10', '2027-05-05'] },
    });
  });

  test('halves of a one-week calendar still give a date', () => {
    const oneWeek = { ...WINTER_SEMESTER_2026, start: '2026-10-05', end: '2026-10-09', daysOff: [] };
    const marker = readWeekMarker('II połowa', oneWeek);
    expect(typeof marker.dates?.from).toBe('string');
  });
});
