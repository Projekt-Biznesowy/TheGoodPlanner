/**
 * Shared HTTP client for backend API calls (ROADMAP C1).
 * Centralizes base URL validation, bearer auth, JSON headers, timeouts, response metadata,
 * and typed failure mapping so domain services never call `fetch` directly or throw.
 */

export const DEFAULT_HTTP_TIMEOUT_MS = 15_000;

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export interface HttpRequestOptions {
  method?: HttpMethod;
  path: string;
  body?: unknown;
  token?: string;
  headers?: Record<string, string>;
  timeoutMs?: number;
  signal?: AbortSignal;
}

export interface HttpUnauthorizedContext {
  path: string;
  error?: string;
}

export type HttpFetch = (input: string, init?: RequestInit) => Promise<Response>;

export interface HttpClientOptions {
  baseUrl?: string | null;
  fetchFn?: HttpFetch;
  timeoutMs?: number;
  now?: () => number;
  onUnauthorized?: (context: HttpUnauthorizedContext) => void | Promise<void>;
  /** Overrides production-mode HTTPS enforcement (defaults to `!__DEV__` / `NODE_ENV === 'production'`). */
  isProduction?: boolean;
}

export type HttpSuccess<T> = {
  ok: true;
  status: number;
  data: T;
  etag?: string;
  planVersion?: number;
  planHash?: string;
};

export type HttpFailure =
  | {
      ok: false;
      kind: 'api-error';
      status: number;
      error: string;
      retryAfterSeconds?: number;
      body?: unknown;
    }
  | {
      ok: false;
      kind: 'server-error';
      status: number;
      error?: string;
      retryAfterSeconds?: number;
    }
  | {
      ok: false;
      kind: 'network-error';
      message: string;
    }
  | {
      ok: false;
      kind: 'timeout';
      message: string;
    }
  | {
      ok: false;
      kind: 'invalid-response';
      status: number;
      message: string;
    };

export type HttpResult<T> = HttpSuccess<T> | HttpFailure;

export interface HttpClient {
  readonly baseUrl: string | null;
  request<T = unknown>(options: HttpRequestOptions): Promise<HttpResult<T>>;
  get<T = unknown>(
    path: string,
    options?: Omit<HttpRequestOptions, 'method' | 'path' | 'body'>,
  ): Promise<HttpResult<T>>;
  post<T = unknown>(path: string, options?: Omit<HttpRequestOptions, 'method' | 'path'>): Promise<HttpResult<T>>;
  put<T = unknown>(path: string, options?: Omit<HttpRequestOptions, 'method' | 'path'>): Promise<HttpResult<T>>;
  patch<T = unknown>(path: string, options?: Omit<HttpRequestOptions, 'method' | 'path'>): Promise<HttpResult<T>>;
  delete<T = unknown>(path: string, options?: Omit<HttpRequestOptions, 'method' | 'path'>): Promise<HttpResult<T>>;
}

type HeaderSource = Headers | Record<string, string> | Iterable<[string, string]> | undefined;

/**
 * Validates and normalizes an `http(s)` API base URL.
 * Reads `process.env.EXPO_PUBLIC_API_URL` directly so Expo Babel can inline it; returns `null` when unset or invalid.
 */
export function normalizeApiBaseUrl(raw: string | undefined = process.env.EXPO_PUBLIC_API_URL): string | null {
  const trimmed = raw?.trim();
  if (!trimmed) {
    return null;
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return null;
  }
  if (!parsed.hostname || parsed.username || parsed.password || parsed.search || parsed.hash) {
    return null;
  }
  const normalizedPath = parsed.pathname.replace(/\/+$/, '');
  return `${parsed.protocol}//${parsed.host}${normalizedPath}`;
}

/**
 * Parses an HTTP `Retry-After` header value (integer delay-seconds or HTTP-date) into whole seconds.
 */
export function parseRetryAfter(
  value: string | null | undefined,
  now: () => number = Date.now,
): number | undefined {
  const trimmed = value?.trim();
  if (!trimmed) {
    return undefined;
  }
  // Guard numeric forms before Date.parse, because V8 parses strings like "123" as year 123.
  if (/^-?\d+(?:\.\d+)?$/.test(trimmed)) {
    if (!/^\d+$/.test(trimmed)) {
      return undefined;
    }
    const seconds = Number(trimmed);
    return Number.isSafeInteger(seconds) ? seconds : undefined;
  }
  const parsedMs = Date.parse(trimmed);
  if (Number.isNaN(parsedMs)) {
    return undefined;
  }
  return Math.max(0, Math.ceil((parsedMs - now()) / 1000));
}

/**
 * Parses a non-negative integer `X-Plan-Version` header value.
 */
export function parsePlanVersion(value: string | null | undefined): number | undefined {
  const trimmed = value?.trim();
  if (!trimmed || !/^\d+$/.test(trimmed)) {
    return undefined;
  }
  const parsed = Number(trimmed);
  return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : undefined;
}

function readHeader(headers: HeaderSource, targetName: string): string | undefined {
  if (!headers) {
    return undefined;
  }
  const lowerTarget = targetName.toLowerCase();
  if (typeof (headers as Headers).get === 'function') {
    const value = (headers as Headers).get(targetName);
    return value ?? undefined;
  }
  if (Symbol.iterator in Object(headers)) {
    for (const [key, value] of headers as Iterable<[string, string]>) {
      if (key.toLowerCase() === lowerTarget) {
        return value;
      }
    }
    return undefined;
  }
  for (const [key, value] of Object.entries(headers as Record<string, string>)) {
    if (key.toLowerCase() === lowerTarget) {
      return value;
    }
  }
  return undefined;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function normalizeRelativePath(path: string): string | null {
  const trimmed = path.trim();
  if (!trimmed || /^[a-zA-Z][a-zA-Z\d+\-.]*:/.test(trimmed) || trimmed.startsWith('//')) {
    return null;
  }
  return trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
}

function buildRequestHeaders(
  customHeaders: Record<string, string> | undefined,
  token: string | undefined,
  hasJsonBody: boolean,
): Record<string, string> {
  const headers: Record<string, string> = {};
  if (customHeaders) {
    for (const [key, value] of Object.entries(customHeaders)) {
      const lower = key.toLowerCase();
      if (lower === 'content-type' || (token && lower === 'authorization')) {
        continue;
      }
      headers[key] = value;
    }
  }
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  // Fastify rejects bodyless requests (such as POST /auth/sign-out) that carry Content-Type: application/json.
  if (hasJsonBody) {
    headers['Content-Type'] = 'application/json';
  }
  return headers;
}

async function readJsonBody(response: Response): Promise<{ ok: true; value: unknown } | { ok: false }> {
  const candidate = response as unknown as {
    text?: () => Promise<string>;
    json?: () => Promise<unknown>;
  };
  if (typeof candidate.text === 'function') {
    const text = await candidate.text();
    if (!text.trim()) {
      return { ok: false };
    }
    try {
      return { ok: true, value: JSON.parse(text) as unknown };
    } catch {
      return { ok: false };
    }
  }
  if (typeof candidate.json === 'function') {
    try {
      return { ok: true, value: await candidate.json() };
    } catch {
      return { ok: false };
    }
  }
  return { ok: false };
}

function extractRetryAfterFromBody(body: unknown): number | undefined {
  if (!isRecord(body)) {
    return undefined;
  }
  const value = body.retryAfterSeconds;
  if (typeof value === 'number' && Number.isFinite(value) && value >= 0) {
    return value;
  }
  return undefined;
}

function extractErrorCode(body: unknown): string | undefined {
  if (!isRecord(body)) {
    return undefined;
  }
  return typeof body.error === 'string' && body.error.length > 0 ? body.error : undefined;
}

function isTimeoutError(error: unknown, timedOut: boolean): boolean {
  if (timedOut) {
    return true;
  }
  return error instanceof Error && error.name === 'TimeoutError';
}


const SENSITIVE_BODY_KEYS: ReadonlySet<string> = new Set([
  'password',
  'newpassword',
  'currentpassword',
  'token',
]);

const PRIVATE_192_168_HOST_RE =
  /^192\.168\.(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)$/;

function isDevBuild(): boolean {
  if (typeof __DEV__ === 'boolean') {
    return __DEV__;
  }
  return process.env.NODE_ENV !== 'production';
}

function isExplicitDevHttpUrl(parsed: URL): boolean {
  if (parsed.protocol !== 'http:') {
    return false;
  }
  const host = parsed.hostname.toLowerCase();
  if (host === 'localhost' || host === '127.0.0.1' || host === '[::1]' || host === '::1') {
    return true;
  }
  // Explicit dev LAN exception matching SETUP.md (`http://192.168.x.x:3000`).
  return PRIVATE_192_168_HOST_RE.test(host) && parsed.port === '3000';
}

function isTransportAllowedForCredentials(parsedBase: URL, isProduction: boolean): boolean {
  if (parsedBase.protocol === 'https:') {
    return true;
  }
  if (isProduction) {
    return false;
  }
  return isExplicitDevHttpUrl(parsedBase);
}

function bodyContainsCredentials(value: unknown, seen = new WeakSet<object>()): boolean {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  if (seen.has(value)) {
    return false;
  }
  seen.add(value);
  if (Array.isArray(value)) {
    return value.some((item) => bodyContainsCredentials(item, seen));
  }
  for (const [key, entry] of Object.entries(value)) {
    if (SENSITIVE_BODY_KEYS.has(key.toLowerCase()) && entry !== undefined && entry !== null && entry !== '') {
      return true;
    }
    if (bodyContainsCredentials(entry, seen)) {
      return true;
    }
  }
  return false;
}

function hasRequestCredentials(req: HttpRequestOptions, headers: Record<string, string>): boolean {
  if (req.token && req.token.trim().length > 0) {
    return true;
  }
  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() === 'authorization' && value.trim().length > 0) {
      return true;
    }
  }
  return req.body !== undefined && bodyContainsCredentials(req.body);
}

/**
 * Creates a shared HTTP client configured against `EXPO_PUBLIC_API_URL` (or an explicit `baseUrl`).
 */
export function createHttpClient(options: HttpClientOptions = {}): HttpClient {
  const baseUrl =
    options.baseUrl === undefined
      ? normalizeApiBaseUrl(process.env.EXPO_PUBLIC_API_URL)
      : normalizeApiBaseUrl(options.baseUrl ?? undefined);
  
  const parsedBaseUrl = baseUrl ? new URL(baseUrl) : null;
  const isProduction = options.isProduction ?? !isDevBuild();
  
  const defaultTimeoutMs = options.timeoutMs ?? DEFAULT_HTTP_TIMEOUT_MS;
  const now = options.now ?? Date.now;

  async function invokeUnauthorized(path: string, errorCode: string | undefined): Promise<void> {
    if (!options.onUnauthorized) {
      return;
    }
    try {
      await options.onUnauthorized({ path, error: errorCode });
    } catch {
      // Never let a consumer hook turn a typed HTTP failure into an uncaught exception.
    }
  }

  async function request<T = unknown>(req: HttpRequestOptions): Promise<HttpResult<T>> {
    const method: HttpMethod = req.method ?? 'GET';
    if (!baseUrl) {
      return {
        ok: false,
        kind: 'network-error',
        message: 'API base URL is not configured or invalid',
      };
    }

    const relativePath = normalizeRelativePath(req.path);
    if (!relativePath) {
      return {
        ok: false,
        kind: 'network-error',
        message: 'Request path must be relative to the API base URL',
      };
    }

    const fetchImpl = options.fetchFn ?? globalThis.fetch;
    if (typeof fetchImpl !== 'function') {
      return {
        ok: false,
        kind: 'network-error',
        message: 'Fetch API is unavailable',
      };
    }

    if (req.signal?.aborted) {
      return {
        ok: false,
        kind: 'network-error',
        message: 'Request was aborted',
      };
    }

    const hasJsonBody = req.body !== undefined && method !== 'GET';
    let serializedBody: string | undefined;
    if (hasJsonBody) {
      try {
        serializedBody = JSON.stringify(req.body);
      } catch {
        return {
          ok: false,
          kind: 'network-error',
          message: 'Request body could not be serialized as JSON',
        };
      }
      if (serializedBody === undefined) {
        return {
          ok: false,
          kind: 'network-error',
          message: 'Request body could not be serialized as JSON',
        };
      }
    }

    const controller = new AbortController();
    let timedOut = false;
    let timeoutId: ReturnType<typeof setTimeout> | undefined;
    const timeoutMs = req.timeoutMs ?? defaultTimeoutMs;
    const onExternalAbort = () => controller.abort();

    if (req.signal) {
      req.signal.addEventListener('abort', onExternalAbort, { once: true });
    }
    if (Number.isFinite(timeoutMs) && timeoutMs > 0) {
      timeoutId = setTimeout(() => {
        timedOut = true;
        controller.abort();
      }, timeoutMs);
    }

    try {
      const headers = buildRequestHeaders(req.headers, req.token, hasJsonBody);
      
      if (
        parsedBaseUrl &&
        hasRequestCredentials(req, headers) &&
        !isTransportAllowedForCredentials(parsedBaseUrl, isProduction)
      ) {
        return {
          ok: false,
          kind: 'network-error',
          message: isProduction
            ? 'HTTPS is required when sending passwords or tokens in production builds'
            : 'HTTPS or an explicit local development URL is required when sending passwords or tokens',
        };
      }
      const init: RequestInit = {
        method,
        headers,
        redirect: 'error',

        signal: controller.signal,
        ...(hasJsonBody ? { body: serializedBody } : {}),
      };
      const response = await fetchImpl(`${baseUrl}${relativePath}`, init);

      const headerSource = response.headers as unknown as HeaderSource;
      const etag = readHeader(headerSource, 'etag')?.trim() || undefined;
      const planVersion = parsePlanVersion(readHeader(headerSource, 'x-plan-version'));
      const planHash = readHeader(headerSource, 'x-plan-hash')?.trim() || undefined;
      const retryAfterHeader = parseRetryAfter(readHeader(headerSource, 'retry-after'), now);

      if (response.status === 204 || response.status === 304) {
        return {
          ok: true,
          status: response.status,
          data: undefined as T,
          ...(etag ? { etag } : {}),
          ...(planVersion !== undefined ? { planVersion } : {}),
          ...(planHash ? { planHash } : {}),
        };
      }

      if (response.status >= 200 && response.status < 300) {
        const parsed = await readJsonBody(response);
        if (!parsed.ok) {
          return {
            ok: false,
            kind: 'invalid-response',
            status: response.status,
            message: 'Malformed or empty JSON response',
          };
        }
        return {
          ok: true,
          status: response.status,
          data: parsed.value as T,
          ...(etag ? { etag } : {}),
          ...(planVersion !== undefined ? { planVersion } : {}),
          ...(planHash ? { planHash } : {}),
        };
      }

      if (response.status >= 500) {
        const parsed = await readJsonBody(response);
        const errorCode = parsed.ok ? extractErrorCode(parsed.value) : undefined;
        return {
          ok: false,
          kind: 'server-error',
          status: response.status,
          ...(errorCode ? { error: errorCode } : {}),
          ...(retryAfterHeader !== undefined ? { retryAfterSeconds: retryAfterHeader } : {}),
        };
      }

      if (response.status >= 400 && response.status < 500) {
        const parsed = await readJsonBody(response);
        const errorCode = parsed.ok ? extractErrorCode(parsed.value) : undefined;

        if (response.status === 401 && (Boolean(req.token) || errorCode === 'unauthorized')) {
          await invokeUnauthorized(relativePath, errorCode);
        }

        if (!parsed.ok || !errorCode) {
          return {
            ok: false,
            kind: 'invalid-response',
            status: response.status,
            message: 'Malformed or non-JSON error response',
          };
        }

        const retryAfterSeconds = retryAfterHeader ?? extractRetryAfterFromBody(parsed.value);
        return {
          ok: false,
          kind: 'api-error',
          status: response.status,
          error: errorCode,
          ...(retryAfterSeconds !== undefined ? { retryAfterSeconds } : {}),
          body: parsed.value,
        };
      }

      return {
        ok: false,
        kind: 'invalid-response',
        status: response.status,
        message: `Unexpected HTTP status ${response.status}`,
      };
    } catch (error) {
      if (isTimeoutError(error, timedOut)) {
        return {
          ok: false,
          kind: 'timeout',
          message: 'Request timed out',
        };
      }
      return {
        ok: false,
        kind: 'network-error',
        message: error instanceof Error && error.message ? error.message : 'Network request failed',
      };
    } finally {
      if (timeoutId !== undefined) {
        clearTimeout(timeoutId);
      }
      if (req.signal) {
        req.signal.removeEventListener('abort', onExternalAbort);
      }
    }
  }

  return {
    baseUrl,
    request,
    get(path, opts) {
      return request({ ...opts, method: 'GET', path });
    },
    post(path, opts) {
      return request({ ...opts, method: 'POST', path });
    },
    put(path, opts) {
      return request({ ...opts, method: 'PUT', path });
    },
    patch(path, opts) {
      return request({ ...opts, method: 'PATCH', path });
    },
    delete(path, opts) {
      return request({ ...opts, method: 'DELETE', path });
    },
  };
}
