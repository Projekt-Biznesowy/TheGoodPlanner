import { afterEach, describe, expect, jest, test } from '@jest/globals';

import { isMockPlanImport, planImportService, resolveConfiguredCohortId } from '@/services/plan-import';
import {
  createPlanImportHttpClient,
  type PlanImportFormDataLike,
  type PlanImportUploadProgressEvent,
  type PlanImportXhrLike,
} from '@/services/plan-import-http';
import type { PlanImportProgress, XlsxImportResponse } from '@/services/plan-import-types';

const VALID_COHORT_ID = '11111111-1111-4111-8111-111111111101';
const ALT_COHORT_ID = '22222222-2222-4222-8222-222222222202';
const VALID_TOKEN = 'session-token-admin-123';

interface AppendedEntry {
  name: string;
  value: unknown;
  fileName?: string;
}

class FakeFormData implements PlanImportFormDataLike {
  readonly entries: AppendedEntry[] = [];

  append(name: string, value: unknown, fileName?: string): void {
    this.entries.push({ name, value, fileName });
  }
}

class FakeXhr implements PlanImportXhrLike {
  status = 0;
  responseText = '';
  timeout = 0;
  method = '';
  url = '';
  async = true;
  headers: Record<string, string> = {};
  sentBody: unknown = null;
  aborted = false;
  throwOnSend = false;

  upload = {
    onprogress: null as ((event: PlanImportUploadProgressEvent) => void) | null,
    onload: null as (() => void) | null,
  };

  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  ontimeout: (() => void) | null = null;
  onabort: (() => void) | null = null;

  open(method: string, url: string, async = true): void {
    this.method = method;
    this.url = url;
    this.async = async;
  }

  setRequestHeader(name: string, value: string): void {
    this.headers[name] = value;
  }

  send(body: unknown): void {
    if (this.throwOnSend) {
      throw new Error('send failed');
    }
    this.sentBody = body;
  }

  abort(): void {
    this.aborted = true;
  }

  emitUploadProgress(event: PlanImportUploadProgressEvent): void {
    this.upload.onprogress?.(event);
  }

  emitUploadLoad(): void {
    this.upload.onload?.();
  }

  emitResponse(status: number, body: unknown): void {
    this.status = status;
    this.responseText = typeof body === 'string' ? body : JSON.stringify(body);
    this.onload?.();
  }

  emitError(): void {
    this.onerror?.();
  }

  emitTimeout(): void {
    this.ontimeout?.();
  }

  emitAbort(): void {
    this.onabort?.();
  }
}

function makeImportResponse(overrides: Partial<XlsxImportResponse> = {}): XlsxImportResponse {
  return {
    importId: '22222222-2222-4222-8222-222222222201',
    cohortId: VALID_COHORT_ID,
    status: 'COMPLETED',
    fileName: 'inf-zima-2026-2027.xlsx',
    fileSize: 48210,
    fileSha256: '9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08',
    newCount: 14,
    changedCount: 0,
    conflictCount: 0,
    planVersion: 1,
    planHash: 'sha256:4a7f9c2e1b8d0f3a',
    report: {
      warnings: [],
      errors: [],
    },
    completedAt: '2026-12-07T10:15:00.000Z',
    ...overrides,
  };
}

function setupHarness(config: { apiUrl?: string; defaultCohortId?: string } = {}) {
  const xhrs: FakeXhr[] = [];
  const forms: FakeFormData[] = [];
  const client = createPlanImportHttpClient({
    apiUrl: 'apiUrl' in config ? config.apiUrl : 'https://api.example.com/',
    defaultCohortId: 'defaultCohortId' in config ? config.defaultCohortId : VALID_COHORT_ID,
    createXhr: () => {
      const xhr = new FakeXhr();
      xhrs.push(xhr);
      return xhr;
    },
    createFormData: () => {
      const form = new FakeFormData();
      forms.push(form);
      return form;
    },
  });

  return { client, xhrs, forms };
}

const ORIGINAL_API_URL = process.env.EXPO_PUBLIC_API_URL;
const ORIGINAL_COHORT_ID = process.env.EXPO_PUBLIC_DEFAULT_COHORT_ID;

afterEach(() => {
  if (ORIGINAL_API_URL === undefined) {
    delete process.env.EXPO_PUBLIC_API_URL;
  } else {
    process.env.EXPO_PUBLIC_API_URL = ORIGINAL_API_URL;
  }

  if (ORIGINAL_COHORT_ID === undefined) {
    delete process.env.EXPO_PUBLIC_DEFAULT_COHORT_ID;
  } else {
    process.env.EXPO_PUBLIC_DEFAULT_COHORT_ID = ORIGINAL_COHORT_ID;
  }
});

describe('planImportHttpClient preflight validation', () => {
  test('returns api-not-configured when API URL is missing or invalid without opening XHR', async () => {
    const missing = setupHarness({ apiUrl: '' });
    const resMissing = await missing.client.importPlanXlsx({
      file: { name: 'plan.xlsx', uri: 'file:///plan.xlsx' },
      token: VALID_TOKEN,
    });
    expect(resMissing).toEqual({ ok: false, error: 'api-not-configured' });
    expect(missing.xhrs).toHaveLength(0);

    const invalid = setupHarness({ apiUrl: 'ftp://invalid.local' });
    const resInvalid = await invalid.client.importPlanXlsx({
      file: { name: 'plan.xlsx', uri: 'file:///plan.xlsx' },
      token: VALID_TOKEN,
    });
    expect(resInvalid).toEqual({ ok: false, error: 'api-not-configured' });
    expect(invalid.xhrs).toHaveLength(0);
  });

  test('rejects non-loopback http URLs and accepts https or loopback http URLs', async () => {
    for (const insecureUrl of ['http://api.example.com', 'http://192.168.1.25:3000']) {
      const insecure = setupHarness({ apiUrl: insecureUrl });
      const result = await insecure.client.importPlanXlsx({
        file: { name: 'plan.xlsx', uri: 'file:///plan.xlsx' },
        token: VALID_TOKEN,
      });
      expect(result).toEqual({ ok: false, error: 'api-not-configured' });
      expect(insecure.xhrs).toHaveLength(0);
    }

    for (const allowedUrl of [
      'https://api.example.com',
      'http://localhost:3000',
      'http://127.0.0.1:3000',
      'http://[::1]:3000',
    ]) {
      const allowed = setupHarness({ apiUrl: allowedUrl });
      const promise = allowed.client.importPlanXlsx({
        file: { name: 'plan.xlsx', uri: 'file:///plan.xlsx' },
        token: VALID_TOKEN,
      });
      expect(allowed.xhrs).toHaveLength(1);
      expect(allowed.xhrs[0].url).toBe(`${allowedUrl}/imports/xlsx`);
      allowed.xhrs[0].emitResponse(201, makeImportResponse());
      expect((await promise).ok).toBe(true);
    }
  });

  test('resolves explicit, trimmed, and env-configured cohort UUIDs safely', () => {
    expect(resolveConfiguredCohortId(VALID_COHORT_ID)).toBe(VALID_COHORT_ID);
    expect(resolveConfiguredCohortId(`  ${ALT_COHORT_ID}  `)).toBe(ALT_COHORT_ID);
    expect(resolveConfiguredCohortId('not-a-uuid')).toBeNull();

    process.env.EXPO_PUBLIC_DEFAULT_COHORT_ID = ` ${VALID_COHORT_ID} `;
    expect(resolveConfiguredCohortId()).toBe(VALID_COHORT_ID);

    process.env.EXPO_PUBLIC_DEFAULT_COHORT_ID = 'invalid';
    expect(resolveConfiguredCohortId()).toBeNull();
  });

  test('returns cohort-not-configured when cohort ID is missing or not a UUID', async () => {
    const missing = setupHarness({ defaultCohortId: '' });
    const resMissing = await missing.client.importPlanXlsx({
      file: { name: 'plan.xlsx', uri: 'file:///plan.xlsx' },
      token: VALID_TOKEN,
    });
    expect(resMissing).toEqual({ ok: false, error: 'cohort-not-configured' });
    expect(missing.xhrs).toHaveLength(0);

    const malformed = setupHarness({ defaultCohortId: 'not-a-uuid' });
    const resMalformed = await malformed.client.importPlanXlsx({
      file: { name: 'plan.xlsx', uri: 'file:///plan.xlsx' },
      token: VALID_TOKEN,
    });
    expect(resMalformed).toEqual({ ok: false, error: 'cohort-not-configured' });
    expect(malformed.xhrs).toHaveLength(0);
  });

  test('reads EXPO_PUBLIC_API_URL and EXPO_PUBLIC_DEFAULT_COHORT_ID from environment at call time', async () => {
    process.env.EXPO_PUBLIC_API_URL = 'http://127.0.0.1:3000/';
    process.env.EXPO_PUBLIC_DEFAULT_COHORT_ID = VALID_COHORT_ID;

    const xhrs: FakeXhr[] = [];
    const client = createPlanImportHttpClient({
      createXhr: () => {
        const xhr = new FakeXhr();
        xhrs.push(xhr);
        return xhr;
      },
      createFormData: () => new FakeFormData(),
    });

    const promise = client.importPlanXlsx({
      file: { name: 'plan.xlsx', uri: 'file:///plan.xlsx' },
      token: VALID_TOKEN,
    });

    expect(xhrs).toHaveLength(1);
    expect(xhrs[0].url).toBe('http://127.0.0.1:3000/imports/xlsx');

    xhrs[0].emitResponse(201, makeImportResponse());
    const result = await promise;
    expect(result.ok).toBe(true);
  });

  test('returns unauthorized when token is empty without opening XHR', async () => {
    const { client, xhrs } = setupHarness();
    const result = await client.importPlanXlsx({
      file: { name: 'plan.xlsx', uri: 'file:///plan.xlsx' },
      token: '   ',
    });

    expect(result).toEqual({ ok: false, error: 'unauthorized' });
    expect(xhrs).toHaveLength(0);
  });

  test('returns invalid-input when filename or file payload is missing', async () => {
    const { client, xhrs } = setupHarness();

    const noName = await client.importPlanXlsx({
      file: { name: '  ', uri: 'file:///plan.xlsx' },
      token: VALID_TOKEN,
    });
    expect(noName).toEqual({ ok: false, error: 'invalid-input' });

    const noPayload = await client.importPlanXlsx({
      file: { name: 'plan.xlsx' },
      token: VALID_TOKEN,
    });
    expect(noPayload).toEqual({ ok: false, error: 'invalid-input' });
    expect(xhrs).toHaveLength(0);
  });

  test('returns aborted immediately when signal is already aborted', async () => {
    const { client, xhrs } = setupHarness();
    const controller = new AbortController();
    controller.abort();

    const result = await client.importPlanXlsx({
      file: { name: 'plan.xlsx', uri: 'file:///plan.xlsx' },
      token: VALID_TOKEN,
      signal: controller.signal,
    });

    expect(result).toEqual({ ok: false, error: 'aborted' });
    expect(xhrs).toHaveLength(0);
  });
});

describe('planImportHttpClient request construction', () => {
  test('sends POST to /imports/xlsx with Bearer token, Accept header, and no manual Content-Type', async () => {
    const { client, xhrs, forms } = setupHarness({ apiUrl: 'https://api.example.com///' });

    const promise = client.importPlanXlsx({
      file: { name: 'plan.xlsx', uri: 'file:///plan.xlsx' },
      token: VALID_TOKEN,
      cohortId: ` ${ALT_COHORT_ID} `,
    });

    expect(xhrs).toHaveLength(1);
    const xhr = xhrs[0];
    expect(xhr.method).toBe('POST');
    expect(xhr.url).toBe('https://api.example.com/imports/xlsx');
    expect(xhr.headers).toEqual({
      Authorization: `Bearer ${VALID_TOKEN}`,
      Accept: 'application/json',
    });
    expect(Object.keys(xhr.headers).some((k) => k.toLowerCase() === 'content-type')).toBe(false);
    expect(xhr.sentBody).toBe(forms[0]);
    expect(forms[0].entries[0]).toEqual({
      name: 'cohortId',
      value: ALT_COHORT_ID,
      fileName: undefined,
    });

    xhr.emitResponse(201, makeImportResponse({ cohortId: ALT_COHORT_ID }));
    const result = await promise;
    expect(result).toEqual({
      ok: true,
      data: makeImportResponse({ cohortId: ALT_COHORT_ID }),
    });
  });

  test('appends Web File or Blob with filename to FormData', async () => {
    const { client, xhrs, forms } = setupHarness();
    const webBlob = { size: 128, type: 'application/octet-stream' } as unknown as Blob;

    const promise = client.importPlanXlsx({
      file: { name: 'inf-zima.xlsx', file: webBlob, size: 128 },
      token: VALID_TOKEN,
    });

    expect(forms[0].entries).toEqual([
      { name: 'cohortId', value: VALID_COHORT_ID, fileName: undefined },
      { name: 'file', value: webBlob, fileName: 'inf-zima.xlsx' },
    ]);

    xhrs[0].emitResponse(201, makeImportResponse());
    await promise;
  });

  test('appends native uri asset with explicit or inferred XLSX/XLS MIME type', async () => {
    const { client, xhrs, forms } = setupHarness();

    const p1 = client.importPlanXlsx({
      file: { name: 'mat.xls', uri: 'content://picker/1' },
      token: VALID_TOKEN,
    });
    expect(forms[0].entries[1]).toEqual({
      name: 'file',
      value: {
        uri: 'content://picker/1',
        name: 'mat.xls',
        type: 'application/vnd.ms-excel',
      },
      fileName: undefined,
    });
    xhrs[0].emitResponse(201, makeImportResponse());
    await p1;

    const p2 = client.importPlanXlsx({
      file: { name: 'inf.xlsx', uri: 'file:///inf.xlsx' },
      token: VALID_TOKEN,
    });
    expect(forms[1].entries[1]).toEqual({
      name: 'file',
      value: {
        uri: 'file:///inf.xlsx',
        name: 'inf.xlsx',
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      },
      fileName: undefined,
    });
    xhrs[1].emitResponse(201, makeImportResponse());
    await p2;

    const p3 = client.importPlanXlsx({
      file: { name: 'custom.xlsx', uri: 'file:///custom.xlsx', mimeType: 'application/custom' },
      token: VALID_TOKEN,
    });
    expect(forms[2].entries[1]).toEqual({
      name: 'file',
      value: {
        uri: 'file:///custom.xlsx',
        name: 'custom.xlsx',
        type: 'application/custom',
      },
      fileName: undefined,
    });
    xhrs[2].emitResponse(201, makeImportResponse());
    await p3;
  });
});

describe('planImportHttpClient progress and responses', () => {
  test('emits upload progress and switches once to processing phase when bytes are sent', async () => {
    const { client, xhrs } = setupHarness();
    const events: PlanImportProgress[] = [];

    const promise = client.importPlanXlsx({
      file: { name: 'plan.xlsx', uri: 'file:///plan.xlsx', size: 1000 },
      token: VALID_TOKEN,
      onProgress: (event) => events.push(event),
    });

    const xhr = xhrs[0];
    xhr.emitUploadProgress({ lengthComputable: true, loaded: 500, total: 1000 });
    xhr.emitUploadProgress({ lengthComputable: true, loaded: 1000, total: 1000 });
    xhr.emitUploadLoad();
    xhr.emitResponse(201, makeImportResponse());

    await promise;

    expect(events).toEqual([
      { phase: 'uploading', loadedBytes: 0, totalBytes: 1000, percent: 0 },
      { phase: 'uploading', loadedBytes: 500, totalBytes: 1000, percent: 50 },
      { phase: 'processing', loadedBytes: 1000, totalBytes: 1000, percent: 100 },
    ]);
  });

  test('switches to processing phase on upload.onload when onprogress does not fire', async () => {
    const { client, xhrs } = setupHarness();
    const events: PlanImportProgress[] = [];

    const promise = client.importPlanXlsx({
      file: { name: 'plan.xlsx', uri: 'file:///plan.xlsx', size: 2048 },
      token: VALID_TOKEN,
      onProgress: (event) => events.push(event),
    });

    const xhr = xhrs[0];
    xhr.emitUploadLoad();
    xhr.emitResponse(201, makeImportResponse());

    await promise;

    expect(events).toEqual([
      { phase: 'uploading', loadedBytes: 0, totalBytes: 2048, percent: 0 },
      { phase: 'processing', loadedBytes: 2048, totalBytes: 2048, percent: 100 },
    ]);
  });

  test('emits indeterminate upload progress when lengthComputable is false', async () => {
    const { client, xhrs } = setupHarness();
    const events: PlanImportProgress[] = [];

    const promise = client.importPlanXlsx({
      file: { name: 'plan.xlsx', uri: 'file:///plan.xlsx' },
      token: VALID_TOKEN,
      onProgress: (event) => events.push(event),
    });

    const xhr = xhrs[0];
    xhr.emitUploadProgress({ lengthComputable: false, loaded: 400, total: 0 });
    xhr.emitUploadLoad();
    xhr.emitResponse(201, makeImportResponse());

    await promise;

    expect(events).toEqual([
      { phase: 'uploading', loadedBytes: 0, totalBytes: null, percent: null },
      { phase: 'uploading', loadedBytes: 400, totalBytes: null, percent: null },
      { phase: 'processing', loadedBytes: 400, totalBytes: null, percent: 100 },
    ]);
  });

  test('returns parsed response for 201 COMPLETED and 201 ERROR with row errors', async () => {
    const { client, xhrs } = setupHarness();
    const errorPayload = makeImportResponse({
      status: 'ERROR',
      newCount: 0,
      planVersion: 0,
      report: {
        warnings: ['w. 2 · Brak prowadzącego · Kolumna Prowadzący'],
        errors: ['w. 5 · Niepoprawne godziny zajęć · Kolumna Godziny'],
      },
    });

    const promise = client.importPlanXlsx({
      file: { name: 'bad.xlsx', uri: 'file:///bad.xlsx' },
      token: VALID_TOKEN,
    });
    xhrs[0].emitResponse(201, errorPayload);

    const result = await promise;
    expect(result).toEqual({ ok: true, data: errorPayload });
  });

  test('returns server-error when 201 response body is malformed or incomplete', async () => {
    const { client, xhrs } = setupHarness();

    const p1 = client.importPlanXlsx({
      file: { name: 'plan.xlsx', uri: 'file:///plan.xlsx' },
      token: VALID_TOKEN,
    });
    xhrs[0].emitResponse(201, 'not-json');
    expect(await p1).toEqual({ ok: false, error: 'server-error', status: 201 });

    const p2 = client.importPlanXlsx({
      file: { name: 'plan.xlsx', uri: 'file:///plan.xlsx' },
      token: VALID_TOKEN,
    });
    xhrs[1].emitResponse(201, { importId: '123' });
    expect(await p2).toEqual({ ok: false, error: 'server-error', status: 201 });
  });

  test.each([
    [400, 'invalid-input'],
    [401, 'unauthorized'],
    [403, 'forbidden'],
    [404, 'not-found'],
    [413, 'file-too-large'],
    [422, 'invalid-xlsx'],
    [500, 'server-error'],
    [503, 'server-error'],
    [200, 'server-error'],
  ] as const)('maps HTTP status %i to %s', async (status, expectedError) => {
    const { client, xhrs } = setupHarness();
    const promise = client.importPlanXlsx({
      file: { name: 'plan.xlsx', uri: 'file:///plan.xlsx' },
      token: VALID_TOKEN,
    });

    xhrs[0].emitResponse(status, { error: 'backend-code' });
    const result = await promise;
    expect(result).toEqual({ ok: false, error: expectedError, status });
  });

  test('maps XHR error, timeout, and synchronous send throw to network-error', async () => {
    const { client, xhrs } = setupHarness();

    const pError = client.importPlanXlsx({
      file: { name: 'plan.xlsx', uri: 'file:///plan.xlsx' },
      token: VALID_TOKEN,
    });
    xhrs[0].emitError();
    expect(await pError).toEqual({ ok: false, error: 'network-error' });

    const pTimeout = client.importPlanXlsx({
      file: { name: 'plan.xlsx', uri: 'file:///plan.xlsx' },
      token: VALID_TOKEN,
    });
    xhrs[1].emitTimeout();
    expect(await pTimeout).toEqual({ ok: false, error: 'network-error' });

    const throwClient = createPlanImportHttpClient({
      apiUrl: 'https://api.example.com',
      defaultCohortId: VALID_COHORT_ID,
      createXhr: () => {
        const xhr = new FakeXhr();
        xhr.throwOnSend = true;
        return xhr;
      },
      createFormData: () => new FakeFormData(),
    });
    const resThrow = await throwClient.importPlanXlsx({
      file: { name: 'plan.xlsx', uri: 'file:///plan.xlsx' },
      token: VALID_TOKEN,
    });
    expect(resThrow).toEqual({ ok: false, error: 'network-error' });
  });

  test('aborts in-flight XHR via AbortController and ignores late events', async () => {
    const { client, xhrs } = setupHarness();
    const controller = new AbortController();
    const onProgress = jest.fn();

    const promise = client.importPlanXlsx({
      file: { name: 'plan.xlsx', uri: 'file:///plan.xlsx', size: 1000 },
      token: VALID_TOKEN,
      signal: controller.signal,
      onProgress,
    });

    controller.abort();
    expect(xhrs[0].aborted).toBe(true);

    xhrs[0].emitUploadProgress({ lengthComputable: true, loaded: 500, total: 1000 });
    xhrs[0].emitResponse(201, makeImportResponse());

    const result = await promise;
    expect(result).toEqual({ ok: false, error: 'aborted' });
    expect(onProgress).toHaveBeenCalledTimes(1);
  });

  test('does not call xhr.send when aborted synchronously during initial onProgress', async () => {
    const xhrs: FakeXhr[] = [];
    const client = createPlanImportHttpClient({
      apiUrl: 'https://api.example.com',
      defaultCohortId: VALID_COHORT_ID,
      createXhr: () => {
        const xhr = new FakeXhr();
        xhrs.push(xhr);
        return xhr;
      },
      createFormData: () => new FakeFormData(),
    });
    const controller = new AbortController();

    const result = await client.importPlanXlsx({
      file: { name: 'plan.xlsx', uri: 'file:///plan.xlsx', size: 1000 },
      token: VALID_TOKEN,
      signal: controller.signal,
      onProgress: () => {
        controller.abort();
      },
    });

    expect(result).toEqual({ ok: false, error: 'aborted' });
    expect(xhrs).toHaveLength(1);
    expect(xhrs[0].aborted).toBe(true);
    expect(xhrs[0].sentBody).toBeNull();
  });

  test('exports planImportService entry point with importPlanXlsx and importPlanPdf methods', () => {
    expect(typeof planImportService.importPlanXlsx).toBe('function');
    expect(typeof planImportService.importPlanPdf).toBe('function');
  });

  test('selects the mock only when the API URL is unset or blank', () => {
    delete process.env.EXPO_PUBLIC_API_URL;
    expect(isMockPlanImport()).toBe(true);
    expect(isMockPlanImport(undefined)).toBe(true);
    expect(isMockPlanImport('   ')).toBe(true);
    expect(isMockPlanImport('https://api.example.com')).toBe(false);
  });
});

describe('planImportHttpClient PDF upload', () => {
  test('sends cohortId, layout and one file part per pdf to /imports/pdf with Bearer auth', async () => {
    const { client, xhrs, forms } = setupHarness();
    const webPdf = { size: 2048, type: 'application/pdf' } as unknown as Blob;

    const promise = client.importPlanPdf({
      files: [
        { name: 'inf-pon.pdf', uri: 'file:///inf-pon.pdf', size: 1000 },
        { name: 'inf-wt.pdf', file: webPdf, size: 2048 },
        { name: 'inf-sr.pdf', uri: 'content://inf-sr', mimeType: 'application/x-pdf', size: 500 },
      ],
      layout: 'cards',
      token: VALID_TOKEN,
    });

    const xhr = xhrs[0];
    expect(xhr.method).toBe('POST');
    expect(xhr.url).toBe('https://api.example.com/imports/pdf');
    expect(xhr.headers).toEqual({ Authorization: `Bearer ${VALID_TOKEN}`, Accept: 'application/json' });
    expect(xhr.sentBody).toBe(forms[0]);
    expect(forms[0].entries).toEqual([
      { name: 'cohortId', value: VALID_COHORT_ID, fileName: undefined },
      { name: 'layout', value: 'cards', fileName: undefined },
      {
        name: 'file',
        value: { uri: 'file:///inf-pon.pdf', name: 'inf-pon.pdf', type: 'application/pdf' },
        fileName: undefined,
      },
      { name: 'file', value: webPdf, fileName: 'inf-wt.pdf' },
      {
        name: 'file',
        value: { uri: 'content://inf-sr', name: 'inf-sr.pdf', type: 'application/x-pdf' },
        fileName: undefined,
      },
    ]);

    const response = makeImportResponse({ fileName: 'inf-pon.pdf, inf-wt.pdf, inf-sr.pdf', fileSize: 3548 });
    xhr.emitResponse(201, response);
    expect(await promise).toEqual({ ok: true, data: response });
  });

  test('gives the pdf upload a longer timeout than the xlsx upload', async () => {
    const { client, xhrs } = setupHarness();

    void client.importPlanXlsx({ file: { name: 'plan.xlsx', uri: 'file:///plan.xlsx' }, token: VALID_TOKEN });
    void client.importPlanPdf({
      files: [{ name: 'imf.pdf', uri: 'file:///imf.pdf', size: 10 }],
      layout: 'grid',
      token: VALID_TOKEN,
    });

    expect(xhrs[0].timeout).toBe(60_000);
    expect(xhrs[1].timeout).toBe(180_000);
  });

  test('reports the summed size of all pdf files as upload progress', async () => {
    const { client, xhrs } = setupHarness();
    const onProgress = jest.fn<(progress: PlanImportProgress) => void>();

    const promise = client.importPlanPdf({
      files: [
        { name: 'a.pdf', uri: 'file:///a.pdf', size: 300 },
        { name: 'b.pdf', uri: 'file:///b.pdf', size: 700 },
      ],
      layout: 'cards',
      token: VALID_TOKEN,
      onProgress,
    });

    expect(onProgress).toHaveBeenCalledWith({ phase: 'uploading', loadedBytes: 0, totalBytes: 1000, percent: 0 });
    xhrs[0].emitUploadLoad();
    expect(onProgress).toHaveBeenLastCalledWith({
      phase: 'processing',
      loadedBytes: 1000,
      totalBytes: 1000,
      percent: 100,
    });
    xhrs[0].emitResponse(201, makeImportResponse());
    await promise;
  });

  test('refuses a wrong file count for the layout without opening XHR', async () => {
    const { client, xhrs } = setupHarness();
    const pdf = (name: string) => ({ name, uri: `file:///${name}` });

    const results = await Promise.all([
      client.importPlanPdf({ files: [pdf('a.pdf'), pdf('b.pdf')], layout: 'grid', token: VALID_TOKEN }),
      client.importPlanPdf({ files: [], layout: 'cards', token: VALID_TOKEN }),
      client.importPlanPdf({
        files: Array.from({ length: 8 }, (_, i) => pdf(`${i}.pdf`)),
        layout: 'cards',
        token: VALID_TOKEN,
      }),
    ]);

    for (const result of results) {
      expect(result).toEqual({ ok: false, error: 'invalid-input' });
    }
    expect(xhrs).toHaveLength(0);
  });

  test('refuses a pdf part without a file payload without opening XHR', async () => {
    const { client, xhrs } = setupHarness();

    const result = await client.importPlanPdf({
      files: [{ name: 'a.pdf', uri: 'file:///a.pdf' }, { name: 'b.pdf' }],
      layout: 'cards',
      token: VALID_TOKEN,
    });

    expect(result).toEqual({ ok: false, error: 'invalid-input' });
    expect(xhrs).toHaveLength(0);
  });

  test.each(['invalid-pdf', 'pdf-no-text-layer', 'pdf-unknown-layout', 'pdf-reader-timeout'] as const)(
    'maps a 422 %s body to the same typed error',
    async (code) => {
      const { client, xhrs } = setupHarness();
      const promise = client.importPlanPdf({
        files: [{ name: 'imf.pdf', uri: 'file:///imf.pdf' }],
        layout: 'grid',
        token: VALID_TOKEN,
      });
      xhrs[0].emitResponse(422, { error: code });
      expect(await promise).toEqual({ ok: false, error: code, status: 422 });
    },
  );

  test('maps a 422 with an unknown or unreadable body to invalid-pdf', async () => {
    const { client, xhrs } = setupHarness();
    const input = { files: [{ name: 'imf.pdf', uri: 'file:///imf.pdf' }], layout: 'grid' as const, token: VALID_TOKEN };

    const unknown = client.importPlanPdf(input);
    xhrs[0].emitResponse(422, { error: 'invalid-xlsx' });
    const unreadable = client.importPlanPdf(input);
    xhrs[1].emitResponse(422, 'not json');

    expect(await unknown).toEqual({ ok: false, error: 'invalid-pdf', status: 422 });
    expect(await unreadable).toEqual({ ok: false, error: 'invalid-pdf', status: 422 });
  });

  test('keeps mapping a 422 from the xlsx endpoint to invalid-xlsx whatever the body says', async () => {
    const { client, xhrs } = setupHarness();
    const promise = client.importPlanXlsx({ file: { name: 'plan.xlsx', uri: 'file:///plan.xlsx' }, token: VALID_TOKEN });
    xhrs[0].emitResponse(422, { error: 'pdf-no-text-layer' });
    expect(await promise).toEqual({ ok: false, error: 'invalid-xlsx', status: 422 });
  });

  test('maps 400, 401, 403, 404 and 413 from the pdf endpoint like the xlsx endpoint', async () => {
    const { client, xhrs } = setupHarness();
    const cases = [
      [400, 'invalid-input'],
      [401, 'unauthorized'],
      [403, 'forbidden'],
      [404, 'not-found'],
      [413, 'file-too-large'],
      [500, 'server-error'],
    ] as const;

    for (const [index, [status, error]] of cases.entries()) {
      const promise = client.importPlanPdf({
        files: [{ name: 'imf.pdf', uri: 'file:///imf.pdf' }],
        layout: 'grid',
        token: VALID_TOKEN,
      });
      xhrs[index].emitResponse(status, { error });
      expect(await promise).toEqual({ ok: false, error, status });
    }
  });

  test('maps 503 to unavailable only for pdf with error unavailable, and keeps server-error otherwise', async () => {
    const { client, xhrs } = setupHarness();

    const pdfUnavailable = client.importPlanPdf({
      files: [{ name: 'imf.pdf', uri: 'file:///imf.pdf' }],
      layout: 'grid',
      token: VALID_TOKEN,
    });
    xhrs[0].emitResponse(503, { error: 'unavailable' });
    expect(await pdfUnavailable).toEqual({ ok: false, error: 'unavailable', status: 503 });

    const pdfOther503 = client.importPlanPdf({
      files: [{ name: 'imf.pdf', uri: 'file:///imf.pdf' }],
      layout: 'grid',
      token: VALID_TOKEN,
    });
    xhrs[1].emitResponse(503, { error: 'proxy-busy' });
    expect(await pdfOther503).toEqual({ ok: false, error: 'server-error', status: 503 });

    const xlsxUnavailable = client.importPlanXlsx({
      file: { name: 'plan.xlsx', uri: 'file:///plan.xlsx' },
      token: VALID_TOKEN,
    });
    xhrs[2].emitResponse(503, { error: 'unavailable' });
    expect(await xlsxUnavailable).toEqual({ ok: false, error: 'server-error', status: 503 });
  });

  test('cancels an in-flight pdf upload through the abort signal', async () => {
    const { client, xhrs } = setupHarness();
    const controller = new AbortController();
    const promise = client.importPlanPdf({
      files: [{ name: 'imf.pdf', uri: 'file:///imf.pdf' }],
      layout: 'grid',
      token: VALID_TOKEN,
      signal: controller.signal,
    });

    controller.abort();

    expect(await promise).toEqual({ ok: false, error: 'aborted' });
    expect(xhrs[0].aborted).toBe(true);
  });

  test('returns invalid-input without calling send when FormData creation or append throws', async () => {
    const xhrsCreateFail: FakeXhr[] = [];
    const createFailClient = createPlanImportHttpClient({
      apiUrl: 'https://api.example.com',
      defaultCohortId: VALID_COHORT_ID,
      createXhr: () => {
        const xhr = new FakeXhr();
        xhrsCreateFail.push(xhr);
        return xhr;
      },
      createFormData: () => {
        throw new Error('FormData unavailable');
      },
    });

    const resCreateFail = await createFailClient.importPlanPdf({
      files: [{ name: 'imf.pdf', uri: 'file:///imf.pdf' }],
      layout: 'grid',
      token: VALID_TOKEN,
    });
    expect(resCreateFail).toEqual({ ok: false, error: 'invalid-input' });
    expect(xhrsCreateFail).toHaveLength(0);

    const xhrsAppendFail: FakeXhr[] = [];
    const appendFailClient = createPlanImportHttpClient({
      apiUrl: 'https://api.example.com',
      defaultCohortId: VALID_COHORT_ID,
      createXhr: () => {
        const xhr = new FakeXhr();
        xhrsAppendFail.push(xhr);
        return xhr;
      },
      createFormData: () => ({
        append(name: string) {
          if (name === 'file') {
            throw new Error('append failed');
          }
        },
      }),
    });

    const resAppendFail = await appendFailClient.importPlanPdf({
      files: [{ name: 'imf.pdf', uri: 'file:///imf.pdf' }],
      layout: 'grid',
      token: VALID_TOKEN,
    });
    expect(resAppendFail).toEqual({ ok: false, error: 'invalid-input' });
    expect(xhrsAppendFail).toHaveLength(0);
  });
});
