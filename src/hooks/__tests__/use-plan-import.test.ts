import { describe, expect, jest, test } from '@jest/globals';

import { MAX_PLAN_FILE_SIZE_BYTES } from '@/data/import-file';
import { getPlanImportErrorCopy } from '@/data/import-report';
import {
  createPlanImportController,
  INITIAL_PLAN_IMPORT_SNAPSHOT,
  normalizePickedPlanAsset,
  type PlanImportSnapshot,
} from '@/hooks/use-plan-import';
import type {
  ImportPlanPdfInput,
  ImportPlanXlsxInput,
  PdfImportLayout,
  PlanImportFileAsset,
  PlanImportResult,
  PlanImportService,
  XlsxImportResponse,
} from '@/services/plan-import-types';

function makeResponse(overrides: Partial<XlsxImportResponse> = {}): XlsxImportResponse {
  return {
    importId: '22222222-2222-4222-8222-222222222201',
    cohortId: '11111111-1111-4111-8111-111111111101',
    status: 'COMPLETED',
    fileName: 'inf-zima-2026-2027.xlsx',
    fileSize: 4096,
    fileSha256: 'abc123',
    newCount: 18,
    changedCount: 0,
    conflictCount: 0,
    planVersion: 3,
    planHash: 'sha256:999',
    report: {
      warnings: [],
      errors: [],
    },
    completedAt: '2026-12-08T12:00:00.000Z',
    ...overrides,
  };
}

function createDeferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function setupController(options: {
  token?: string | null;
  isOffline?: boolean;
  pickDocument?: () => Promise<PlanImportFileAsset | null>;
  importPlanXlsx?: (input: ImportPlanXlsxInput) => Promise<PlanImportResult>;
  pickPdfDocuments?: (layout: PdfImportLayout) => Promise<PlanImportFileAsset[]>;
  importPlanPdf?: (input: ImportPlanPdfInput) => Promise<PlanImportResult>;
} = {}) {
  const snapshots: PlanImportSnapshot[] = [];
  const calls: ImportPlanXlsxInput[] = [];
  const pdfCalls: ImportPlanPdfInput[] = [];
  const onUnauthorized = jest.fn<(expectedToken?: string) => void>();

  const service: PlanImportService = {
    importPlanXlsx: jest.fn(async (input: ImportPlanXlsxInput): Promise<PlanImportResult> => {
      calls.push(input);
      if (options.importPlanXlsx) {
        return options.importPlanXlsx(input);
      }
      return { ok: true, data: makeResponse() };
    }),
    importPlanPdf: jest.fn(async (input: ImportPlanPdfInput): Promise<PlanImportResult> => {
      pdfCalls.push(input);
      if (options.importPlanPdf) {
        return options.importPlanPdf(input);
      }
      return { ok: true, data: makeResponse() };
    }),
  };

  const pickPdfDocuments = jest.fn(
    options.pickPdfDocuments ??
      (async (): Promise<PlanImportFileAsset[]> => [{ name: 'imf.pdf', uri: 'file:///imf.pdf', size: 2048 }]),
  );

  const pickDocument = jest.fn(
    options.pickDocument ?? (async () => ({ name: 'plan.xlsx', uri: 'file:///plan.xlsx', size: 2048 })),
  );

  let currentToken: string | null = 'token' in options ? (options.token ?? null) : 'admin-token-1';
  let currentOffline = Boolean(options.isOffline);

  const controller = createPlanImportController({
    service,
    pickDocument,
    pickPdfDocuments,
    getToken: () => currentToken,
    getIsOffline: () => currentOffline,
    onUnauthorized,
    onSnapshot: (snapshot) => {
      snapshots.push(snapshot);
    },
  });

  return {
    controller,
    snapshots,
    calls,
    pdfCalls,
    service,
    pickDocument,
    pickPdfDocuments,
    onUnauthorized,
    setToken: (next: string | null) => {
      currentToken = next;
    },
    setOffline: (next: boolean) => {
      currentOffline = next;
    },
  };
}

describe('createPlanImportController', () => {
  test('starts in the pick phase with no file, progress, report, or error', () => {
    const { controller, snapshots } = setupController();

    expect(controller.getSnapshot()).toEqual(INITIAL_PLAN_IMPORT_SNAPSHOT);
    expect(snapshots).toEqual([]);
  });

  test('preserves the current state when document picking is canceled or throws', async () => {
    const { controller, snapshots, pickDocument } = setupController({
      pickDocument: async () => null,
    });

    await controller.pickFile();
    expect(controller.getSnapshot()).toEqual(INITIAL_PLAN_IMPORT_SNAPSHOT);
    expect(snapshots).toEqual([]);

    controller.selectFile({ name: 'plan.xlsx', uri: 'file:///plan.xlsx', size: 1024 });
    await controller.submit();
    expect(controller.getSnapshot().phase).toBe('report');

    pickDocument.mockRejectedValueOnce(new Error('picker failed'));
    await controller.pickFile();
    expect(controller.getSnapshot().phase).toBe('report');

    const failedHarness = setupController({
      importPlanXlsx: async () => ({ ok: false, error: 'network-error' }),
    });
    failedHarness.controller.selectFile({ name: 'plan.xlsx', uri: 'file:///plan.xlsx', size: 1024 });
    await failedHarness.controller.submit();
    expect(failedHarness.controller.getSnapshot().phase).toBe('error');

    failedHarness.pickDocument.mockResolvedValueOnce(null);
    await failedHarness.controller.pickFile();
    expect(failedHarness.controller.getSnapshot().phase).toBe('error');
  });

  test('moves invalid extensions and files over 10 MB to invalid-file without calling the service', async () => {
    const pdfHarness = setupController({
      pickDocument: async () => ({ name: 'plan.pdf', uri: 'file:///plan.pdf', size: 1024 }),
    });
    await pdfHarness.controller.pickFile();

    expect(pdfHarness.controller.getSnapshot()).toMatchObject({
      phase: 'invalid-file',
      file: {
        name: 'plan.pdf',
        extension: 'PDF',
        valid: false,
      },
      report: null,
      error: null,
    });
    expect(pdfHarness.controller.getSnapshot().file?.validationError).toContain('XLSX');
    await pdfHarness.controller.submit();
    expect(pdfHarness.calls).toHaveLength(0);

    const oversizedHarness = setupController({
      pickDocument: async () => ({
        name: 'huge.xlsx',
        uri: 'file:///huge.xlsx',
        size: MAX_PLAN_FILE_SIZE_BYTES + 1,
      }),
    });
    await oversizedHarness.controller.pickFile();

    expect(oversizedHarness.controller.getSnapshot()).toMatchObject({
      phase: 'invalid-file',
      file: {
        name: 'huge.xlsx',
        extension: 'XLSX',
        valid: false,
      },
    });
    expect(oversizedHarness.controller.getSnapshot().file?.validationError).toContain('10 MB');
    await oversizedHarness.controller.submit();
    expect(oversizedHarness.calls).toHaveLength(0);
  });

  test('stages a valid file in ready phase before uploading and streams progress on submit', async () => {
    const deferred = createDeferred<PlanImportResult>();
    const { controller, snapshots, calls } = setupController({
      importPlanXlsx: async () => deferred.promise,
    });

    await controller.pickFile();

    expect(controller.getSnapshot()).toMatchObject({
      phase: 'ready',
      file: {
        name: 'plan.xlsx',
        sizeLabel: '2 KB',
        kind: 'xlsx',
        extension: 'XLSX',
        valid: true,
      },
      progress: null,
      report: null,
      error: null,
    });
    expect(calls).toHaveLength(0);

    const submitPromise = controller.submit();

    expect(calls).toHaveLength(1);
    expect(calls[0].token).toBe('admin-token-1');
    expect(calls[0].file).toEqual({ name: 'plan.xlsx', uri: 'file:///plan.xlsx', size: 2048 });
    expect(controller.getSnapshot().phase).toBe('uploading');
    expect(controller.getSnapshot().progress).toBeNull();

    calls[0].onProgress?.({ phase: 'uploading', loadedBytes: 1024, totalBytes: 2048, percent: 50 });
    expect(controller.getSnapshot()).toMatchObject({
      phase: 'uploading',
      progress: { phase: 'uploading', loadedBytes: 1024, totalBytes: 2048, percent: 50 },
    });

    calls[0].onProgress?.({ phase: 'processing', loadedBytes: 2048, totalBytes: 2048, percent: 100 });
    expect(controller.getSnapshot()).toMatchObject({
      phase: 'uploading',
      progress: { phase: 'processing', loadedBytes: 2048, totalBytes: 2048, percent: 100 },
    });

    deferred.resolve({
      ok: true,
      data: makeResponse({
        status: 'COMPLETED',
        newCount: 10,
        planVersion: 4,
        report: {
          warnings: ['w. 3 · Brak prowadzącego · Kolumna Prowadzący'],
          errors: ['w. 9 · Brak sali · Kolumna Sala'],
        },
      }),
    });
    await submitPromise;

    const finalSnapshot = controller.getSnapshot();
    expect(finalSnapshot.phase).toBe('report');
    expect(finalSnapshot.report).toMatchObject({
      outcome: 'completed-with-errors',
      planVersionLabel: 'v4',
      primaryAction: 'reupload-corrected',
      summary: { validCount: 10, errorCount: 1, warningCount: 1 },
    });
    expect(snapshots.map((s) => s.phase)).toEqual(['ready', 'uploading', 'uploading', 'uploading', 'report']);
  });

  test('adapts clean COMPLETED and ERROR backend responses into report phase', async () => {
    const cleanHarness = setupController({
      importPlanXlsx: async () => ({
        ok: true,
        data: makeResponse({ status: 'COMPLETED', newCount: 24, planVersion: 7 }),
      }),
    });
    cleanHarness.controller.selectFile({ name: 'clean.xls', uri: 'file:///clean.xls', size: 4096 });
    await cleanHarness.controller.submit();

    expect(cleanHarness.controller.getSnapshot().report).toMatchObject({
      outcome: 'completed',
      planReplaced: true,
      primaryAction: 'done',
      planVersionLabel: 'v7',
    });

    const errorHarness = setupController({
      importPlanXlsx: async () => ({
        ok: true,
        data: makeResponse({
          status: 'ERROR',
          newCount: 0,
          planVersion: 2,
          report: {
            warnings: [],
            errors: ['w. 12 · Niepoprawne godziny zajęć · Kolumna Godziny'],
          },
        }),
      }),
    });
    errorHarness.controller.selectFile({ name: 'bad.xlsx', uri: 'file:///bad.xlsx', size: 4096 });
    await errorHarness.controller.submit();

    expect(errorHarness.controller.getSnapshot().report).toMatchObject({
      outcome: 'error',
      planReplaced: false,
      primaryAction: 'reupload-corrected',
      planVersionLabel: 'v2',
    });
  });

  test('ignores duplicate submit taps while an upload is already in flight', async () => {
    const deferred = createDeferred<PlanImportResult>();
    const { controller, calls } = setupController({
      importPlanXlsx: async () => deferred.promise,
    });

    controller.selectFile({ name: 'plan.xlsx', uri: 'file:///plan.xlsx', size: 2048 });
    const first = controller.submit();
    const second = controller.submit();

    expect(calls).toHaveLength(1);

    deferred.resolve({ ok: true, data: makeResponse() });
    await Promise.all([first, second]);
    expect(controller.getSnapshot().phase).toBe('report');
  });

  test('aborts an in-flight upload on reset and ignores late progress or aborted responses', async () => {
    const deferred = createDeferred<PlanImportResult>();
    const { controller, calls, snapshots } = setupController({
      importPlanXlsx: async () => deferred.promise,
    });

    controller.selectFile({ name: 'plan.xlsx', uri: 'file:///plan.xlsx', size: 2048 });
    const submitPromise = controller.submit();
    const signal = calls[0].signal;
    expect(signal?.aborted).toBe(false);

    controller.reset();

    expect(signal?.aborted).toBe(true);
    expect(controller.getSnapshot()).toEqual(INITIAL_PLAN_IMPORT_SNAPSHOT);

    calls[0].onProgress?.({ phase: 'uploading', loadedBytes: 1000, totalBytes: 2048, percent: 49 });
    deferred.resolve({ ok: false, error: 'aborted' });
    await submitPromise;

    expect(controller.getSnapshot()).toEqual(INITIAL_PLAN_IMPORT_SNAPSHOT);
    expect(snapshots[snapshots.length - 1]).toEqual(INITIAL_PLAN_IMPORT_SNAPSHOT);
  });

  test('aborts an in-flight upload on dispose and suppresses late snapshot emissions', async () => {
    const deferred = createDeferred<PlanImportResult>();
    const { controller, calls, snapshots } = setupController({
      importPlanXlsx: async () => deferred.promise,
    });

    controller.selectFile({ name: 'plan.xlsx', uri: 'file:///plan.xlsx', size: 2048 });
    const submitPromise = controller.submit();
    const countBeforeDispose = snapshots.length;
    const signal = calls[0].signal;

    controller.dispose();
    expect(signal?.aborted).toBe(true);

    calls[0].onProgress?.({ phase: 'processing', loadedBytes: 2048, totalBytes: 2048, percent: 100 });
    deferred.resolve({ ok: true, data: makeResponse() });
    await submitPromise;

    expect(snapshots).toHaveLength(countBeforeDispose);
  });

  test('retains the picked asset on retryable failures and reuses it on retry', async () => {
    let attempt = 0;
    const { controller, calls } = setupController({
      importPlanXlsx: async () => {
        attempt += 1;
        if (attempt === 1) {
          return { ok: false, error: 'network-error' };
        }
        return { ok: true, data: makeResponse({ newCount: 19, planVersion: 5 }) };
      },
    });

    const asset: PlanImportFileAsset = {
      name: 'inf.xlsx',
      uri: 'content://picker/inf.xlsx',
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      size: 8192,
    };
    controller.selectFile(asset);
    await controller.submit();

    expect(controller.getSnapshot()).toMatchObject({
      phase: 'error',
      error: 'network-error',
      file: { asset },
    });

    await controller.retry();

    expect(calls).toHaveLength(2);
    expect(calls[1].file).toEqual(asset);
    expect(controller.getSnapshot()).toMatchObject({
      phase: 'report',
      report: {
        planVersionLabel: 'v5',
        summary: { validCount: 19 },
      },
    });
  });

  test('ignores retry for non-retryable errors such as invalid-xlsx', async () => {
    const { controller, calls } = setupController({
      importPlanXlsx: async () => ({ ok: false, error: 'invalid-xlsx', status: 422 }),
    });

    controller.selectFile({ name: 'bad.xlsx', uri: 'file:///bad.xlsx', size: 1024 });
    await controller.submit();

    expect(controller.getSnapshot()).toMatchObject({
      phase: 'error',
      error: 'invalid-xlsx',
    });

    await controller.retry();
    expect(calls).toHaveLength(1);
  });

  test('maps unexpected rejections from the import service to network-error', async () => {
    const { controller } = setupController({
      importPlanXlsx: async () => {
        throw new Error('Unexpected XHR crash');
      },
    });

    controller.selectFile({ name: 'plan.xlsx', uri: 'file:///plan.xlsx', size: 1024 });
    await controller.submit();

    expect(controller.getSnapshot()).toMatchObject({
      phase: 'error',
      error: 'network-error',
    });
  });

  test('calls onUnauthorized when the backend rejects with unauthorized or token is missing', async () => {
    const { controller, onUnauthorized } = setupController({
      token: 'expired-token',
      importPlanXlsx: async () => ({ ok: false, error: 'unauthorized', status: 401 }),
    });

    controller.selectFile({ name: 'plan.xlsx', uri: 'file:///plan.xlsx', size: 1024 });
    await controller.submit();

    expect(controller.getSnapshot()).toMatchObject({
      phase: 'error',
      error: 'unauthorized',
    });
    expect(onUnauthorized).toHaveBeenCalledWith('expired-token');

    const emptyTokenHarness = setupController({
      token: null,
      importPlanXlsx: async () => ({ ok: false, error: 'unauthorized' }),
    });
    emptyTokenHarness.controller.selectFile({ name: 'plan.xlsx', uri: 'file:///plan.xlsx', size: 1024 });
    await emptyTokenHarness.controller.submit();
    expect(emptyTokenHarness.onUnauthorized).toHaveBeenCalledWith(undefined);
  });

  test('ignores a stale document picker resolution after reset', async () => {
    const pickerDeferred = createDeferred<PlanImportFileAsset | null>();
    const { controller } = setupController({
      pickDocument: async () => pickerDeferred.promise,
    });

    const pickPromise = controller.pickFile();
    controller.reset();
    pickerDeferred.resolve({ name: 'late.xlsx', uri: 'file:///late.xlsx', size: 1024 });
    await pickPromise;

    expect(controller.getSnapshot()).toEqual(INITIAL_PLAN_IMPORT_SNAPSHOT);
  });

  test('skips submit and retry while offline, retains the selected file, and uploads once back online', async () => {
    let attempt = 0;
    const { controller, calls, setOffline } = setupController({
      isOffline: true,
      importPlanXlsx: async () => {
        attempt += 1;
        if (attempt === 1) {
          return { ok: false, error: 'network-error' };
        }
        return { ok: true, data: makeResponse({ planVersion: 9 }) };
      },
    });

    const asset: PlanImportFileAsset = { name: 'inf.xlsx', uri: 'file:///inf.xlsx', size: 4096 };
    controller.selectFile(asset);

    await controller.submit();
    expect(calls).toHaveLength(0);
    expect(controller.getSnapshot()).toMatchObject({
      phase: 'ready',
      file: { asset },
    });

    setOffline(false);
    await controller.submit();
    expect(calls).toHaveLength(1);
    expect(controller.getSnapshot().phase).toBe('error');

    setOffline(true);
    await controller.retry();
    expect(calls).toHaveLength(1);
    expect(controller.getSnapshot()).toMatchObject({
      phase: 'error',
      file: { asset },
    });

    setOffline(false);
    await controller.retry();
    expect(calls).toHaveLength(2);
    expect(calls[1].file).toEqual(asset);
    expect(controller.getSnapshot()).toMatchObject({
      phase: 'report',
      report: { planVersionLabel: 'v9' },
    });
  });
});

describe('createPlanImportController with the pdf option', () => {
  const cardFiles: PlanImportFileAsset[] = [
    { name: 'poniedzialek.pdf', uri: 'file:///pon.pdf', size: 1024 },
    { name: 'wtorek.pdf', uri: 'file:///wt.pdf', size: 1024 },
    { name: 'sroda.pdf', uri: 'file:///sr.pdf', size: 1024 },
  ];

  test('uploads one imf grid pdf to the pdf service and shows the report as for xlsx', async () => {
    const { controller, calls, pdfCalls, pickPdfDocuments } = setupController({
      importPlanPdf: async () => ({
        ok: true,
        data: makeResponse({ fileName: 'imf.pdf', newCount: 15, planVersion: 6 }),
      }),
    });

    controller.setFormat('pdf-grid');
    await controller.pickFile();

    expect(pickPdfDocuments).toHaveBeenCalledWith('grid');
    expect(controller.getSnapshot()).toMatchObject({
      phase: 'ready',
      format: 'pdf-grid',
      file: null,
      pdfFiles: [{ name: 'imf.pdf', extension: 'PDF', kind: 'pdf', valid: true }],
      pdfError: null,
    });

    await controller.submit();

    expect(calls).toHaveLength(0);
    expect(pdfCalls).toHaveLength(1);
    expect(pdfCalls[0]).toMatchObject({
      layout: 'grid',
      token: 'admin-token-1',
      files: [{ name: 'imf.pdf', uri: 'file:///imf.pdf', size: 2048 }],
    });
    expect(controller.getSnapshot()).toMatchObject({
      phase: 'report',
      format: 'pdf-grid',
      report: { outcome: 'completed', planVersionLabel: 'v6', summary: { validCount: 15 } },
    });
  });

  test('replaces the grid file when another pdf is picked', () => {
    const { controller } = setupController();

    controller.setFormat('pdf-grid');
    controller.selectPdfFiles([cardFiles[0]]);
    controller.selectPdfFiles([cardFiles[1]]);

    expect(controller.getSnapshot().pdfFiles.map((file) => file.name)).toEqual(['wtorek.pdf']);
  });

  test('sends several fk planer day files in one request after adding and removing files', async () => {
    const { controller, pdfCalls, pickPdfDocuments } = setupController({
      pickPdfDocuments: async () => [cardFiles[2]],
    });

    controller.setFormat('pdf-cards');
    controller.selectPdfFiles([cardFiles[0], cardFiles[1]]);
    await controller.pickFile();
    controller.removePdfFile(1);

    expect(pickPdfDocuments).toHaveBeenCalledWith('cards');
    expect(controller.getSnapshot().pdfFiles.map((file) => file.name)).toEqual(['poniedzialek.pdf', 'sroda.pdf']);

    await controller.submit();

    expect(pdfCalls).toHaveLength(1);
    expect(pdfCalls[0].layout).toBe('cards');
    expect(pdfCalls[0].files.map((file) => file.name)).toEqual(['poniedzialek.pdf', 'sroda.pdf']);
    expect(controller.getSnapshot().phase).toBe('report');
  });

  test('blocks upload with a polish message when more than seven card files are picked', async () => {
    const { controller, pdfCalls } = setupController();
    const seven = Array.from({ length: 7 }, (_, i) => ({ name: `dzien-${i}.pdf`, uri: `file:///d${i}.pdf`, size: 10 }));
    const extra = [{ name: 'dzien-7.pdf', uri: 'file:///d7.pdf', size: 10 }];

    controller.setFormat('pdf-cards');
    controller.selectPdfFiles(seven.slice(0, 5));
    controller.selectPdfFiles([...seven.slice(5), ...extra]);

    expect(controller.getSnapshot()).toMatchObject({ phase: 'invalid-file' });
    expect(controller.getSnapshot().pdfError).toContain('najwyżej 7');
    expect(controller.getSnapshot().pdfFiles).toHaveLength(5);
    await controller.submit();
    expect(pdfCalls).toHaveLength(0);

    controller.selectPdfFiles(seven.slice(5));
    expect(controller.getSnapshot()).toMatchObject({ phase: 'ready', pdfError: null });
    expect(controller.getSnapshot().pdfFiles).toHaveLength(7);
  });

  test('marks a non pdf file in the pdf option as invalid without calling the service', async () => {
    const { controller, pdfCalls } = setupController();

    controller.setFormat('pdf-grid');
    controller.selectPdfFiles([{ name: 'plan.xlsx', uri: 'file:///plan.xlsx', size: 10 }]);

    expect(controller.getSnapshot()).toMatchObject({
      phase: 'invalid-file',
      pdfFiles: [{ name: 'plan.xlsx', valid: false }],
    });
    expect(controller.getSnapshot().pdfError).toContain('nie jest plikiem PDF');
    await controller.submit();
    expect(pdfCalls).toHaveLength(0);
  });

  test('shows the scan error from a 422 and keeps the picked files', async () => {
    const { controller, pdfCalls } = setupController({
      importPlanPdf: async () => ({ ok: false, error: 'pdf-no-text-layer', status: 422 }),
    });

    controller.setFormat('pdf-cards');
    controller.selectPdfFiles(cardFiles);
    await controller.submit();

    expect(controller.getSnapshot()).toMatchObject({
      phase: 'error',
      error: 'pdf-no-text-layer',
      format: 'pdf-cards',
    });
    expect(controller.getSnapshot().pdfFiles).toHaveLength(3);
    expect(getPlanImportErrorCopy('pdf-no-text-layer').description).toContain('skan bez warstwy tekstowej');

    await controller.retry();
    expect(pdfCalls).toHaveLength(1);
  });

  test('shows the unknown layout error from a 422 with a polish message about the chosen layout', async () => {
    const { controller } = setupController({
      importPlanPdf: async () => ({ ok: false, error: 'pdf-unknown-layout', status: 422 }),
    });

    controller.setFormat('pdf-grid');
    controller.selectPdfFiles([cardFiles[0]]);
    await controller.submit();

    const { error } = controller.getSnapshot();
    expect(error).toBe('pdf-unknown-layout');
    expect(getPlanImportErrorCopy(error ?? 'server-error').title).toBe('PDF nie pasuje do wybranego układu');
  });

  test('skips the pdf upload while offline, keeps the files, and uploads them once back online', async () => {
    const { controller, pdfCalls, setOffline } = setupController({ isOffline: true });

    controller.setFormat('pdf-cards');
    controller.selectPdfFiles(cardFiles);
    await controller.submit();

    expect(pdfCalls).toHaveLength(0);
    expect(controller.getSnapshot()).toMatchObject({ phase: 'ready', format: 'pdf-cards' });
    expect(controller.getSnapshot().pdfFiles.map((file) => file.asset)).toEqual(cardFiles);

    setOffline(false);
    await controller.submit();
    expect(pdfCalls).toHaveLength(1);
    expect(pdfCalls[0].files).toEqual(cardFiles);
  });

  test('switching the format clears the selection and keeps the xlsx path on the xlsx service', async () => {
    const { controller, calls, pdfCalls } = setupController();

    controller.setFormat('pdf-cards');
    controller.selectPdfFiles(cardFiles);
    controller.setFormat('xlsx');

    expect(controller.getSnapshot()).toEqual(INITIAL_PLAN_IMPORT_SNAPSHOT);

    await controller.pickFile();
    await controller.submit();

    expect(pdfCalls).toHaveLength(0);
    expect(calls).toHaveLength(1);
    expect(calls[0].file.name).toBe('plan.xlsx');
    expect(controller.getSnapshot()).toMatchObject({ phase: 'report', format: 'xlsx' });
  });

  test('switching from the grid to cards keeps the picked pdf', () => {
    const { controller } = setupController();

    controller.setFormat('pdf-grid');
    controller.selectPdfFiles([cardFiles[0]]);
    controller.setFormat('pdf-cards');

    expect(controller.getSnapshot()).toMatchObject({ phase: 'ready', format: 'pdf-cards' });
    expect(controller.getSnapshot().pdfFiles.map((file) => file.name)).toEqual(['poniedzialek.pdf']);
  });

  test('switching from cards to the grid keeps only the last picked pdf', () => {
    const { controller } = setupController();

    controller.setFormat('pdf-cards');
    controller.selectPdfFiles([cardFiles[0], cardFiles[1]]);
    controller.setFormat('pdf-grid');

    expect(controller.getSnapshot()).toMatchObject({ phase: 'ready', format: 'pdf-grid' });
    expect(controller.getSnapshot().pdfFiles.map((file) => file.name)).toEqual(['wtorek.pdf']);
  });

  test('allows switching pdf layouts after pdf-unknown-layout using the retained file and returns to ready', async () => {
    const { controller, pdfCalls } = setupController({
      importPlanPdf: async ({ layout }) => {
        if (layout === 'grid') {
          return { ok: false, error: 'pdf-unknown-layout', status: 422 };
        }
        return { ok: true, data: makeResponse({ fileName: 'poniedzialek.pdf', newCount: 8, planVersion: 7 }) };
      },
    });

    controller.setFormat('pdf-grid');
    controller.selectPdfFiles([cardFiles[0]]);
    await controller.submit();

    expect(controller.getSnapshot()).toMatchObject({
      phase: 'error',
      error: 'pdf-unknown-layout',
      format: 'pdf-grid',
    });

    controller.setFormat('pdf-cards');

    expect(controller.getSnapshot()).toMatchObject({
      phase: 'ready',
      format: 'pdf-cards',
      error: null,
      pdfError: null,
    });
    expect(controller.getSnapshot().pdfFiles.map((file) => file.name)).toEqual(['poniedzialek.pdf']);

    await controller.submit();
    expect(pdfCalls).toHaveLength(2);
    expect(pdfCalls[1].layout).toBe('cards');
    expect(controller.getSnapshot()).toMatchObject({
      phase: 'report',
      report: { planReplaced: true, simulated: false, planVersionLabel: 'v7' },
    });
  });

  test('forwards simulated mock reports through the controller without marking the plan as replaced', async () => {
    const { controller } = setupController({
      importPlanPdf: async () => ({
        ok: true,
        simulated: true,
        data: makeResponse({ fileName: 'imf.pdf', newCount: 15, planVersion: 2 }),
      }),
    });

    controller.setFormat('pdf-grid');
    controller.selectPdfFiles([cardFiles[0]]);
    await controller.submit();

    expect(controller.getSnapshot()).toMatchObject({
      phase: 'report',
      report: {
        simulated: true,
        planReplaced: false,
        planVersionLabel: 'TRYB DEMO',
        summary: { validCount: 15 },
      },
    });
  });

  test('revokes web blob urls when a File object is returned and keeps native uris untouched', () => {
    const originalRevoke = URL.revokeObjectURL;
    const revokeSpy = jest.fn();
    URL.revokeObjectURL = revokeSpy;
    try {
      const webFile = { size: 1024, type: 'application/pdf' } as unknown as File;
      const webAsset = normalizePickedPlanAsset({
        name: 'imf.pdf',
        uri: 'blob:http://localhost:8081/1234',
        mimeType: 'application/pdf',
        size: 1024,
        lastModified: 100,
        file: webFile,
      });

      expect(revokeSpy).toHaveBeenCalledWith('blob:http://localhost:8081/1234');
      expect(webAsset).toEqual({
        name: 'imf.pdf',
        mimeType: 'application/pdf',
        size: 1024,
        lastModified: 100,
        file: webFile,
      });
      expect(webAsset.uri).toBeUndefined();

      const nativeAsset = normalizePickedPlanAsset({
        name: 'imf.pdf',
        uri: 'file:///cache/imf.pdf',
        mimeType: 'application/pdf',
        size: 1024,
      });
      expect(nativeAsset).toEqual({
        name: 'imf.pdf',
        uri: 'file:///cache/imf.pdf',
        mimeType: 'application/pdf',
        size: 1024,
        lastModified: undefined,
        file: undefined,
      });
    } finally {
      URL.revokeObjectURL = originalRevoke;
    }
  });

  test('reset returns to picking while keeping the chosen pdf format', () => {
    const { controller } = setupController();

    controller.setFormat('pdf-grid');
    controller.selectPdfFiles([cardFiles[0]]);
    controller.reset();

    expect(controller.getSnapshot()).toEqual({ ...INITIAL_PLAN_IMPORT_SNAPSHOT, format: 'pdf-grid' });
  });
});
