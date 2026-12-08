import type {
  ImportPlanXlsxInput,
  PlanImportError,
  PlanImportFileAsset,
  PlanImportResult,
  PlanImportService,
  XlsxImportResponse,
  XlsxImportStatus,
} from '@/services/plan-import-types';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DEFAULT_TIMEOUT_MS = 60_000;
const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const XLS_MIME = 'application/vnd.ms-excel';
const IMPORT_STATUSES = new Set<XlsxImportStatus>(['IN_PROGRESS', 'COMPLETED', 'ERROR']);

export interface PlanImportUploadProgressEvent {
  lengthComputable: boolean;
  loaded: number;
  total: number;
}

export interface PlanImportXhrUploadLike {
  onprogress: ((event: PlanImportUploadProgressEvent) => void) | null;
  onload: (() => void) | null;
}

export interface PlanImportXhrLike {
  status: number;
  responseText: string;
  timeout: number;
  upload: PlanImportXhrUploadLike;
  onload: (() => void) | null;
  onerror: (() => void) | null;
  ontimeout: (() => void) | null;
  onabort: (() => void) | null;
  open(method: string, url: string, async?: boolean): void;
  setRequestHeader(name: string, value: string): void;
  send(body: unknown): void;
  abort(): void;
}

export interface PlanImportFormDataLike {
  append(name: string, value: unknown, fileName?: string): void;
}

export interface PlanImportHttpOptions {
  apiUrl?: string;
  defaultCohortId?: string;
  timeoutMs?: number;
  createXhr?: () => PlanImportXhrLike;
  createFormData?: () => PlanImportFormDataLike;
}

const LOOPBACK_IPV4_REGEX =
  /^127\.(?:25[0-5]|2[0-4]\d|1?\d?\d)\.(?:25[0-5]|2[0-4]\d|1?\d?\d)\.(?:25[0-5]|2[0-4]\d|1?\d?\d)$/;

function isLoopbackHostname(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, '');
  return (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host === '::1' ||
    host === '0:0:0:0:0:0:0:1' ||
    LOOPBACK_IPV4_REGEX.test(host)
  );
}

function normalizeApiUrl(raw: string | undefined): string | null {
  const trimmed = raw?.trim();
  if (!trimmed || !/^https?:\/\//i.test(trimmed)) {
    return null;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:') {
      return trimmed.replace(/\/+$/, '');
    }
    if (parsed.protocol === 'http:' && isLoopbackHostname(parsed.hostname)) {
      return trimmed.replace(/\/+$/, '');
    }
    return null;
  } catch {
    return null;
  }
}

export function resolveConfiguredCohortId(rawCohortId?: string): string | null {
  const candidate = (
    rawCohortId !== undefined ? rawCohortId : process.env.EXPO_PUBLIC_DEFAULT_COHORT_ID
  )?.trim();
  return candidate && UUID_REGEX.test(candidate) ? candidate : null;
}

function resolveMimeType(file: PlanImportFileAsset, fileName: string): string {
  const explicit = file.mimeType?.trim();
  if (explicit) {
    return explicit;
  }
  return /\.xls$/i.test(fileName) ? XLS_MIME : XLSX_MIME;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string');
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function parseXlsxImportResponse(rawText: string): XlsxImportResponse | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return null;
  }

  if (!isRecord(parsed)) {
    return null;
  }

  const {
    importId,
    cohortId,
    status,
    fileName,
    fileSize,
    fileSha256,
    newCount,
    changedCount,
    conflictCount,
    planVersion,
    planHash,
    report,
    completedAt,
  } = parsed;

  if (
    typeof importId !== 'string' ||
    typeof cohortId !== 'string' ||
    typeof status !== 'string' ||
    !IMPORT_STATUSES.has(status as XlsxImportStatus) ||
    typeof fileName !== 'string' ||
    !isFiniteNumber(fileSize) ||
    typeof fileSha256 !== 'string' ||
    !isFiniteNumber(newCount) ||
    !isFiniteNumber(changedCount) ||
    !isFiniteNumber(conflictCount) ||
    !isFiniteNumber(planVersion) ||
    typeof planHash !== 'string' ||
    !isRecord(report) ||
    !isStringArray(report.warnings) ||
    !isStringArray(report.errors) ||
    typeof completedAt !== 'string'
  ) {
    return null;
  }

  return {
    importId,
    cohortId,
    status: status as XlsxImportStatus,
    fileName,
    fileSize,
    fileSha256,
    newCount,
    changedCount,
    conflictCount,
    planVersion,
    planHash,
    report: {
      warnings: report.warnings,
      errors: report.errors,
    },
    completedAt,
  };
}

function mapHttpError(status: number): PlanImportError {
  switch (status) {
    case 400:
      return 'invalid-input';
    case 401:
      return 'unauthorized';
    case 403:
      return 'forbidden';
    case 404:
      return 'not-found';
    case 413:
      return 'file-too-large';
    case 422:
      return 'invalid-xlsx';
    default:
      return 'server-error';
  }
}

export function createPlanImportHttpClient(options: PlanImportHttpOptions = {}): PlanImportService {
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const createXhr =
    options.createXhr ?? (() => new XMLHttpRequest() as unknown as PlanImportXhrLike);
  const createFormData =
    options.createFormData ?? (() => new FormData() as unknown as PlanImportFormDataLike);

  return {
    importPlanXlsx(input: ImportPlanXlsxInput): Promise<PlanImportResult> {
      if (input.signal?.aborted) {
        return Promise.resolve({ ok: false, error: 'aborted' });
      }

      const baseUrl = normalizeApiUrl(
        options.apiUrl !== undefined ? options.apiUrl : process.env.EXPO_PUBLIC_API_URL,
      );
      if (!baseUrl) {
        return Promise.resolve({ ok: false, error: 'api-not-configured' });
      }

      const cohortId = resolveConfiguredCohortId(input.cohortId ?? options.defaultCohortId);
      if (!cohortId) {
        return Promise.resolve({ ok: false, error: 'cohort-not-configured' });
      }

      const token = input.token.trim();
      if (!token) {
        return Promise.resolve({ ok: false, error: 'unauthorized' });
      }

      const fileName = input.file.name.trim();
      const nativeUri = input.file.uri?.trim();
      if (!fileName || (!input.file.file && !nativeUri)) {
        return Promise.resolve({ ok: false, error: 'invalid-input' });
      }

      const formData = createFormData();
      formData.append('cohortId', cohortId);

      if (input.file.file) {
        formData.append('file', input.file.file, fileName);
      } else {
        const mimeType = resolveMimeType(input.file, fileName);
        formData.append('file', {
          uri: nativeUri!,
          name: fileName,
          type: mimeType,
        });
      }

      const initialTotal =
        typeof input.file.size === 'number' && input.file.size > 0 ? input.file.size : null;

      return new Promise((resolve) => {
        const xhr = createXhr();
        let settled = false;
        let processingEmitted = false;
        let lastLoaded = 0;
        let lastTotal: number | null = initialTotal;

        const cleanup = () => {
          input.signal?.removeEventListener('abort', onAbort);
          xhr.onload = null;
          xhr.onerror = null;
          xhr.ontimeout = null;
          xhr.onabort = null;
          xhr.upload.onprogress = null;
          xhr.upload.onload = null;
        };

        const settle = (result: PlanImportResult) => {
          if (settled) {
            return;
          }
          settled = true;
          cleanup();
          resolve(result);
        };

        const emitProcessing = () => {
          if (settled || processingEmitted) {
            return;
          }
          processingEmitted = true;
          const total = lastTotal ?? initialTotal;
          const loaded = total ?? lastLoaded;
          input.onProgress?.({
            phase: 'processing',
            loadedBytes: loaded,
            totalBytes: total,
            percent: 100,
          });
        };

        const onAbort = () => {
          if (settled) {
            return;
          }
          settle({ ok: false, error: 'aborted' });
          try {
            xhr.abort();
          } catch {
            // Ignore abort failures after settlement.
          }
        };

        if (input.signal) {
          input.signal.addEventListener('abort', onAbort, { once: true });
        }

        xhr.upload.onprogress = (event) => {
          if (settled || processingEmitted) {
            return;
          }
          lastLoaded = Math.max(0, event.loaded);
          if (event.lengthComputable && event.total > 0) {
            lastTotal = event.total;
            if (lastLoaded >= event.total) {
              emitProcessing();
              return;
            }
            const percent = Math.min(99, Math.max(0, Math.round((lastLoaded / event.total) * 100)));
            input.onProgress?.({
              phase: 'uploading',
              loadedBytes: lastLoaded,
              totalBytes: event.total,
              percent,
            });
            return;
          }

          input.onProgress?.({
            phase: 'uploading',
            loadedBytes: lastLoaded,
            totalBytes: null,
            percent: null,
          });
        };

        xhr.upload.onload = () => {
          emitProcessing();
        };

        xhr.onload = () => {
          if (xhr.status === 201) {
            const parsed = parseXlsxImportResponse(xhr.responseText);
            if (!parsed) {
              settle({ ok: false, error: 'server-error', status: 201 });
              return;
            }
            settle({ ok: true, data: parsed });
            return;
          }

          settle({ ok: false, error: mapHttpError(xhr.status), status: xhr.status });
        };

        xhr.onerror = () => {
          settle({ ok: false, error: 'network-error' });
        };

        xhr.ontimeout = () => {
          settle({ ok: false, error: 'network-error' });
        };

        xhr.onabort = () => {
          settle({ ok: false, error: 'aborted' });
        };

        try {
          xhr.open('POST', `${baseUrl}/imports/xlsx`, true);
          xhr.timeout = timeoutMs;
          xhr.setRequestHeader('Authorization', `Bearer ${token}`);
          xhr.setRequestHeader('Accept', 'application/json');
          input.onProgress?.({
            phase: 'uploading',
            loadedBytes: 0,
            totalBytes: initialTotal,
            percent: initialTotal ? 0 : null,
          });
          xhr.send(formData);
        } catch {
          settle({ ok: false, error: 'network-error' });
        }
      });
    },
  };
}

export const planImportHttpService: PlanImportService = createPlanImportHttpClient();
