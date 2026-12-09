import { describe, expect, jest, test } from '@jest/globals';

import { createPlanImportMockService } from '@/services/plan-import-mock';
import type { PlanImportProgress } from '@/services/plan-import-types';

const COHORT_ID = '11111111-1111-4111-8111-111111111101';
const NOW = new Date('2026-12-09T10:15:00.000Z');

function makeService() {
  return createPlanImportMockService({ delayMs: 0, now: () => NOW });
}

describe('planImportMockService PDF upload', () => {
  test('returns a completed report with fifteen classes for one grid pdf', async () => {
    const onProgress = jest.fn<(progress: PlanImportProgress) => void>();

    const result = await makeService().importPlanPdf({
      files: [{ name: 'imf-ft-1.pdf', uri: 'file:///imf.pdf', size: 61234 }],
      layout: 'grid',
      token: 'token',
      cohortId: COHORT_ID,
      onProgress,
    });

    expect(result).toEqual({
      ok: true,
      simulated: true,
      data: expect.objectContaining({
        cohortId: COHORT_ID,
        status: 'COMPLETED',
        fileName: 'imf-ft-1.pdf',
        fileSize: 61234,
        newCount: 15,
        planVersion: 2,
        report: { warnings: [], errors: [] },
        completedAt: NOW.toISOString(),
      }),
    });
    expect(onProgress.mock.calls.map(([progress]) => progress.phase)).toEqual(['uploading', 'processing']);
  });

  test('joins card file names, sums their sizes and bumps the plan version on every import', async () => {
    const service = makeService();
    const input = {
      files: [
        { name: 'pon.pdf', size: 100 },
        { name: 'wt.pdf', size: 200 },
      ],
      layout: 'cards' as const,
      token: 'token',
      cohortId: COHORT_ID,
    };

    const first = await service.importPlanPdf(input);
    const second = await service.importPlanPdf(input);

    expect(first).toMatchObject({ ok: true, data: { fileName: 'pon.pdf, wt.pdf', fileSize: 300, planVersion: 2 } });
    expect(second).toMatchObject({ ok: true, data: { planVersion: 3 } });
  });

  test('refuses a wrong file count, a non-pdf file and a missing token like the server', async () => {
    const service = makeService();

    await expect(
      service.importPlanPdf({ files: [{ name: 'a.pdf' }, { name: 'b.pdf' }], layout: 'grid', token: 'token' }),
    ).resolves.toEqual({ ok: false, error: 'invalid-input' });
    await expect(
      service.importPlanPdf({ files: [{ name: 'plan.xlsx' }], layout: 'cards', token: 'token' }),
    ).resolves.toEqual({ ok: false, error: 'invalid-pdf' });
    await expect(
      service.importPlanPdf({ files: [{ name: 'a.pdf' }], layout: 'grid', token: ' ' }),
    ).resolves.toEqual({ ok: false, error: 'unauthorized' });
  });

  test('stops with aborted when the upload is cancelled', async () => {
    const service = createPlanImportMockService({ delayMs: 10_000 });
    const controller = new AbortController();

    const promise = service.importPlanPdf({
      files: [{ name: 'a.pdf' }],
      layout: 'grid',
      token: 'token',
      signal: controller.signal,
    });
    controller.abort();

    await expect(promise).resolves.toEqual({ ok: false, error: 'aborted' });
  });

  test('keeps the xlsx import unavailable without a configured server', async () => {
    await expect(
      makeService().importPlanXlsx({ file: { name: 'plan.xlsx' }, token: 'token' }),
    ).resolves.toEqual({ ok: false, error: 'api-not-configured' });
  });
});
