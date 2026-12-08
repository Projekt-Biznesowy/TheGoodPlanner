import { describe, expect, test } from '@jest/globals';

import { SCHEDULE_DAYS, type ScheduleDay } from '@/data/mock-schedule';
import { WINTER_SEMESTER_2026 } from '@/data/mock-semester';
import { dayLanes, gridHours } from '@/data/week-lanes';

const item = (id: string, startTime: string, endTime: string) => ({ id, startTime, endTime });

describe('dayLanes', () => {
  test('classes that do not overlap take the whole column', () => {
    const lanes = dayLanes([item('a', '8:15', '9:45'), item('b', '10:00', '11:30')]);
    expect(lanes).toEqual({ a: { lane: 0, lanes: 1 }, b: { lane: 0, lanes: 1 } });
  });

  test('overlapping classes sit side by side', () => {
    const lanes = dayLanes([item('own', '12:00', '13:30'), item('added', '12:15', '13:45'), item('later', '14:00', '15:30')]);
    expect(lanes).toEqual({
      own: { lane: 0, lanes: 2 },
      added: { lane: 1, lanes: 2 },
      later: { lane: 0, lanes: 1 },
    });
  });

  test('a lane is reused once its class has ended', () => {
    const lanes = dayLanes([item('a', '8:00', '10:00'), item('b', '8:30', '9:00'), item('c', '9:15', '9:45')]);
    expect(lanes).toEqual({ a: { lane: 0, lanes: 2 }, b: { lane: 1, lanes: 2 }, c: { lane: 1, lanes: 2 } });
  });
});

describe('gridHours', () => {
  const day = (times: [string, string][]): ScheduleDay => ({
    id: 'mon',
    shortLabel: 'Pn',
    dayNumber: '7',
    fullDateLabel: 'Poniedziałek, 7 grudnia',
    classes: times.map(([startTime, endTime], index) => ({
      id: String(index),
      startTime,
      endTime,
      kind: 'lecture',
      title: 'Fizyka',
      room: 'online',
      lecturer: '',
    })),
  });

  test('the demo week keeps the 8:00 to 16:00 grid', () => {
    expect(gridHours(SCHEDULE_DAYS)).toEqual({ first: 8, last: 16 });
  });

  test('a week without classes keeps the 8:00 to 16:00 grid', () => {
    expect(gridHours([day([])])).toEqual({ first: 8, last: 16 });
  });

  test('classes from 7:30 to 21:15 widen the grid to whole hours around them', () => {
    expect(gridHours([day([['7:30', '9:00']]), day([['19:45', '21:15']])])).toEqual({ first: 7, last: 22 });
  });

  test('classes on days off do not widen the grid of a holiday week', () => {
    const holiday = { ...day([['7:30', '9:00'], ['19:45', '21:15']]), date: '2026-12-28' };
    expect(gridHours([holiday], WINTER_SEMESTER_2026)).toEqual({ first: 8, last: 16 });
    expect(gridHours([holiday])).toEqual({ first: 7, last: 22 });
  });

  test('a class without a valid time is left out', () => {
    expect(gridHours([day([['', ''], ['7:30', 'x']])])).toEqual({ first: 7, last: 16 });
  });

  test('a class ending on the hour does not add an empty hour', () => {
    expect(gridHours([day([['17:00', '18:00']])])).toEqual({ first: 8, last: 18 });
  });
});
