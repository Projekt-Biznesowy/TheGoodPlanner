import { describe, expect, test } from '@jest/globals';

import { dayLanes } from '@/data/week-lanes';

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
