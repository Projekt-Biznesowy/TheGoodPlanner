import { describe, expect, jest, test } from '@jest/globals';

import { createChangeNoticesMock } from '@/services/change-notices-mock';
import type { SubmitChangeNoticeInput } from '@/services/change-notices-types';

const sampleInput: SubmitChangeNoticeInput = {
  classId: 'lect-gl1-l3',
  kind: 'room',
  scope: 'occurrence',
  room: '3.12',
  comment: 'W 2.14 nie działa rzutnik.',
};

describe('submit', () => {
  test('succeeds with default options and returns distinct ids on repeated calls', async () => {
    const service = createChangeNoticesMock({ delayMs: 0 });
    const first = await service.submit(sampleInput);
    const second = await service.submit(sampleInput);

    expect(first).toEqual({ ok: true, id: 'cn-1' });
    expect(second).toEqual({ ok: true, id: 'cn-2' });
  });

  test('returns unavailable error by default when shouldFail is true', async () => {
    const service = createChangeNoticesMock({ delayMs: 0, shouldFail: true });
    await expect(service.submit(sampleInput)).resolves.toEqual({ ok: false, error: 'unavailable' });
  });

  test('returns the configured error code when shouldFail is true', async () => {
    const service = createChangeNoticesMock({ delayMs: 0, shouldFail: true, error: 'not-allowed' });
    await expect(service.submit(sampleInput)).resolves.toEqual({ ok: false, error: 'not-allowed' });
  });

  test('supports a shouldFail predicate with input and attempt number and allows retry to succeed', async () => {
    const calls: { input: SubmitChangeNoticeInput; attempt: number }[] = [];
    const service = createChangeNoticesMock({
      delayMs: 0,
      shouldFail: (input, attempt) => {
        calls.push({ input, attempt });
        if (attempt === 1) {
          return 'invalid-input';
        }
        if (attempt === 2) {
          return true;
        }
        return false;
      },
    });

    await expect(service.submit(sampleInput)).resolves.toEqual({ ok: false, error: 'invalid-input' });
    await expect(service.submit(sampleInput)).resolves.toEqual({ ok: false, error: 'unavailable' });
    await expect(service.submit(sampleInput)).resolves.toEqual({ ok: true, id: 'cn-1' });
    expect(calls).toEqual([
      { input: sampleInput, attempt: 1 },
      { input: sampleInput, attempt: 2 },
      { input: sampleInput, attempt: 3 },
    ]);
  });

  test('fails the first attempt with failNext 1 and succeeds on retry', async () => {
    const service = createChangeNoticesMock({ delayMs: 0, failNext: 1 });

    await expect(service.submit(sampleInput)).resolves.toEqual({ ok: false, error: 'unavailable' });
    await expect(service.submit(sampleInput)).resolves.toEqual({ ok: true, id: 'cn-1' });
  });

  test('fails the first two attempts with failNext 2 and succeeds on the third attempt', async () => {
    const service = createChangeNoticesMock({ delayMs: 0, failNext: 2, error: 'unavailable' });

    await expect(service.submit(sampleInput)).resolves.toEqual({ ok: false, error: 'unavailable' });
    await expect(service.submit(sampleInput)).resolves.toEqual({ ok: false, error: 'unavailable' });
    await expect(service.submit(sampleInput)).resolves.toEqual({ ok: true, id: 'cn-1' });
  });

  test('delays resolution until the configured delayMs elapses', async () => {
    jest.useFakeTimers();
    try {
      const service = createChangeNoticesMock({ delayMs: 900 });
      let settled = false;
      const pending = service.submit(sampleInput).then((result) => {
        settled = true;
        return result;
      });

      await jest.advanceTimersByTimeAsync(899);
      expect(settled).toBe(false);

      await jest.advanceTimersByTimeAsync(1);
      expect(settled).toBe(true);
      await expect(pending).resolves.toEqual({ ok: true, id: 'cn-1' });
    } finally {
      jest.useRealTimers();
    }
  });
});
