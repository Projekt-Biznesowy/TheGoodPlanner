import { MAX_PDF_FILES_PER_LAYOUT } from '@/data/import-file';
import type {
  ImportPlanPdfInput,
  ImportPlanXlsxInput,
  PlanImportError,
  PlanImportFileAsset,
  PlanImportProgress,
  PlanImportResult,
  PlanImportService,
  XlsxImportResponse,
  XlsxImportStatus,
} from '@/services/plan-import-types';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DEFAULT_TIMEOUT_MS = 60_000;
const DEFAULT_PDF_TIMEOUT_MS = 180_000;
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

type ImportEndpoint = 'xlsx' | 'pdf';

const PDF_MIME = 'application/pdf';
const PDF_UNPROCESSABLE_ERRORS = new Set<PlanImportError>([
  'invalid-pdf',
  'pdf-no-text-layer',
  'pdf-unknown-layout',
  'pdf-reader-timeout',
]);

function readErrorCode(rawText: string): string | null {
  try {
    const parsed: unknown = JSON.parse(rawText);
    return isRecord(parsed) && typeof parsed.error === 'string' ? parsed.error : null;
  } catch {
    return null;
  }
}

function mapUnprocessable(endpoint: ImportEndpoint, rawText: string): PlanImportError {
  if (endpoint === 'xlsx') {
    return 'invalid-xlsx';
  }
  const code = readErrorCode(rawText) as PlanImportError | null;
  return code && PDF_UNPROCESSABLE_ERRORS.has(code) ? code : 'invalid-pdf';
}

function mapHttpError(status: number, endpoint: ImportEndpoint, rawText: string): PlanImportError {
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
      return mapUnprocessable(endpoint, rawText);
    case 503:
      return endpoint === 'pdf' && readErrorCode(rawText) === 'unavailable'
        ? 'unavailable'
        : 'server-error';
    default:
      return 'server-error';
  }
}

function hasPayload(file: PlanImportFileAsset): boolean {
  return Boolean(file.name.trim()) && Boolean(file.file || file.uri?.trim());
}

function appendFile(
  formData: PlanImportFormDataLike,
  file: PlanImportFileAsset,
  mimeType: (fileName: string) => string,
): void {
  const fileName = file.name.trim();
  if (file.file) {
    formData.append('file', file.file, fileName);
    return;
  }
  formData.append('file', {
    uri: file.uri!.trim(),
    name: fileName,
    type: file.mimeType?.trim() || mimeType(fileName),
  });
}

function knownTotalSize(files: PlanImportFileAsset[]): number | null {
  let total = 0;
  for (const file of files) {
    if (typeof file.size !== 'number' || file.size <= 0) {
      return null;
    }
    total += file.size;
  }
  return total > 0 ? total : null;
}

function isValidPdfFileCount(layout: string, count: number): boolean {
  if (layout !== 'grid' && layout !== 'cards') {
    return false;
  }
  return count >= 1 && count <= MAX_PDF_FILES_PER_LAYOUT[layout];
}

interface UploadRequest {
  endpoint: ImportEndpoint;
  token: string;
  cohortId?: string;
  files: PlanImportFileAsset[];
  extraFields: [string, string][];
  mimeType: (fileName: string) => string;
  onProgress?: (progress: PlanImportProgress) => void;
  signal?: AbortSignal;
}

export function createPlanImportHttpClient(options: PlanImportHttpOptions = {}): PlanImportService {
  const timeoutFor = (endpoint: ImportEndpoint): number =>
    options.timeoutMs ?? (endpoint === 'pdf' ? DEFAULT_PDF_TIMEOUT_MS : DEFAULT_TIMEOUT_MS);
  const createXhr =
    options.createXhr ?? (() => new XMLHttpRequest() as unknown as PlanImportXhrLike);
  const createFormData =
    options.createFormData ?? (() => new FormData() as unknown as PlanImportFormDataLike);

  function upload(request: UploadRequest): Promise<PlanImportResult> {
    if (request.signal?.aborted) {
      return Promise.resolve({ ok: false, error: 'aborted' });
    }

    const baseUrl = normalizeApiUrl(
      options.apiUrl !== undefined ? options.apiUrl : process.env.EXPO_PUBLIC_API_URL,
    );
    if (!baseUrl) {
      return Promise.resolve({ ok: false, error: 'api-not-configured' });
    }

    const cohortId = resolveConfiguredCohortId(request.cohortId ?? options.defaultCohortId);
    if (!cohortId) {
      return Promise.resolve({ ok: false, error: 'cohort-not-configured' });
    }

    const token = request.token.trim();
    if (!token) {
      return Promise.resolve({ ok: false, error: 'unauthorized' });
    }

    if (request.files.length === 0 || !request.files.every(hasPayload)) {
      return Promise.resolve({ ok: false, error: 'invalid-input' });
    }

    let formData: PlanImportFormDataLike;
    try {
      formData = createFormData();
      formData.append('cohortId', cohortId);
      for (const [name, value] of request.extraFields) {
        formData.append(name, value);
      }
      for (const file of request.files) {
        appendFile(formData, file, request.mimeType);
      }
    } catch {
      return Promise.resolve({ ok: false, error: 'invalid-input' });
    }

    const initialTotal = knownTotalSize(request.files);

    return new Promise((resolve) => {
      const xhr = createXhr();
      let settled = false;
      let processingEmitted = false;
      let lastLoaded = 0;
      let lastTotal: number | null = initialTotal;

      const cleanup = () => {
        request.signal?.removeEventListener('abort', onAbort);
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
        request.onProgress?.({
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

      if (request.signal) {
        request.signal.addEventListener('abort', onAbort, { once: true });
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
          request.onProgress?.({
            phase: 'uploading',
            loadedBytes: lastLoaded,
            totalBytes: event.total,
            percent,
          });
          return;
        }

        request.onProgress?.({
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

        settle({
          ok: false,
          error: mapHttpError(xhr.status, request.endpoint, xhr.responseText),
          status: xhr.status,
        });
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
        xhr.open('POST', `${baseUrl}/imports/${request.endpoint}`, true);
        xhr.timeout = timeoutFor(request.endpoint);
        xhr.setRequestHeader('Authorization', `Bearer ${token}`);
        xhr.setRequestHeader('Accept', 'application/json');
        request.onProgress?.({
          phase: 'uploading',
          loadedBytes: 0,
          totalBytes: initialTotal,
          percent: initialTotal ? 0 : null,
        });
        if (settled) {
          return;
        }
        xhr.send(formData);
      } catch {
        settle({ ok: false, error: 'network-error' });
      }
    });
  }

  return {
    importPlanXlsx(input: ImportPlanXlsxInput): Promise<PlanImportResult> {
      return upload({
        endpoint: 'xlsx',
        token: input.token,
        cohortId: input.cohortId,
        files: [input.file],
        extraFields: [],
        mimeType: (fileName) => (/\.xls$/i.test(fileName) ? XLS_MIME : XLSX_MIME),
        onProgress: input.onProgress,
        signal: input.signal,
      });
    },

    importPlanPdf(input: ImportPlanPdfInput): Promise<PlanImportResult> {
      if (!input.signal?.aborted && !isValidPdfFileCount(input.layout, input.files.length)) {
        return Promise.resolve({ ok: false, error: 'invalid-input' });
      }
      return upload({
        endpoint: 'pdf',
        token: input.token,
        cohortId: input.cohortId,
        files: input.files,
        extraFields: [['layout', input.layout]],
        mimeType: () => PDF_MIME,
        onProgress: input.onProgress,
        signal: input.signal,
      });
    },
  };
}

export const planImportHttpService: PlanImportService = createPlanImportHttpClient();
