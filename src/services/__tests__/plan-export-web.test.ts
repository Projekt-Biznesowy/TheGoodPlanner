import { afterEach, beforeEach, describe, expect, jest, test } from '@jest/globals';

import { sharePlanFile } from '@/services/plan-export.web';

const link = { href: '', download: '', click: jest.fn(), remove: jest.fn() };
const createObjectURL = jest.fn(() => 'blob:plan');
const revokeObjectURL = jest.fn();
const originalUrl = { createObjectURL: URL.createObjectURL, revokeObjectURL: URL.revokeObjectURL };

beforeEach(() => {
  jest.useFakeTimers();
  link.click.mockClear();
  revokeObjectURL.mockClear();
  Object.assign(URL, { createObjectURL, revokeObjectURL });
  Object.assign(globalThis, {
    document: { createElement: () => link, body: { appendChild: jest.fn() } },
  });
});

afterEach(() => {
  jest.useRealTimers();
  Object.assign(URL, originalUrl);
  Reflect.deleteProperty(globalThis, 'document');
});

describe('web download of the plan file', () => {
  test('the file is downloaded under its name', async () => {
    await sharePlanFile('BEGIN:VCALENDAR', 'plan-zajec.ics');

    expect(link.download).toBe('plan-zajec.ics');
    expect(link.href).toBe('blob:plan');
    expect(link.click).toHaveBeenCalledTimes(1);
  });

  test('the file link stays alive long enough for a slow browser to read it', async () => {
    await sharePlanFile('BEGIN:VCALENDAR', 'plan-zajec.ics');

    jest.advanceTimersByTime(10_000);
    expect(revokeObjectURL).not.toHaveBeenCalled();

    jest.advanceTimersByTime(60_000);
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:plan');
  });
});
