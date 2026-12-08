import { afterEach, describe, expect, jest, test } from '@jest/globals';

import {
  createHttpClient,
  normalizeApiBaseUrl,
  parsePlanVersion,
  parseRetryAfter,
  type HttpClientOptions,
  type HttpFetch,
} from '@/services/http-client';

function makeResponse({
  status = 200,
  body = '',
  headers = {},
}: {
  status?: number;
  body?: string;
  headers?: Record<string, string>;
}): Response {
  const headerEntries = Object.entries(headers).map(([key, value]) => [key.toLowerCase(), value] as const);
  return {
    status,
    ok: status >= 200 && status < 300,
    headers: {
      get(name: string) {
        const lower = name.toLowerCase();
        const found = headerEntries.find(([key]) => key === lower);
        return found ? found[1] : null;
      },
    } as unknown as Headers,
    text: async () => body,
  } as unknown as Response;
}

describe('normalizeApiBaseUrl', () => {
  const originalApiUrl = process.env.EXPO_PUBLIC_API_URL;

  afterEach(() => {
    if (originalApiUrl === undefined) {
      delete process.env.EXPO_PUBLIC_API_URL;
    } else {
      process.env.EXPO_PUBLIC_API_URL = originalApiUrl;
    }
  });

  test('returns null when EXPO_PUBLIC_API_URL is unset or blank', () => {
    delete process.env.EXPO_PUBLIC_API_URL;
    expect(normalizeApiBaseUrl()).toBeNull();
    expect(normalizeApiBaseUrl('')).toBeNull();
    expect(normalizeApiBaseUrl('   ')).toBeNull();
  });

  test('reads EXPO_PUBLIC_API_URL directly and strips trailing slashes', () => {
    process.env.EXPO_PUBLIC_API_URL = '  HTTP://127.0.0.1:3000///  ';
    expect(normalizeApiBaseUrl()).toBe('http://127.0.0.1:3000');
    expect(normalizeApiBaseUrl('https://api.thegoodplanner.pl/v1/')).toBe('https://api.thegoodplanner.pl/v1');
  });

  test('rejects non-http(s), malformed, or credentialed URLs', () => {
    expect(normalizeApiBaseUrl('ftp://localhost:3000')).toBeNull();
    expect(normalizeApiBaseUrl('javascript:alert(1)')).toBeNull();
    expect(normalizeApiBaseUrl('localhost:3000')).toBeNull();
    expect(normalizeApiBaseUrl('http://user:pass@localhost:3000')).toBeNull();
    expect(normalizeApiBaseUrl('http://localhost:3000?foo=bar')).toBeNull();
    expect(normalizeApiBaseUrl('http://localhost:3000#hash')).toBeNull();
  });
});

describe('parseRetryAfter', () => {
  test('parses non-negative integer seconds and rejects invalid numbers', () => {
    expect(parseRetryAfter('60')).toBe(60);
    expect(parseRetryAfter(' 0 ')).toBe(0);
    expect(parseRetryAfter('86400')).toBe(86400);
    expect(parseRetryAfter('-5')).toBeUndefined();
    expect(parseRetryAfter('12.5')).toBeUndefined();
    expect(parseRetryAfter('12abc')).toBeUndefined();
    expect(parseRetryAfter('99999999999999999999')).toBeUndefined();
    expect(parseRetryAfter(null)).toBeUndefined();
  });

  test('parses HTTP-date values relative to the provided clock', () => {
    const nowMs = Date.parse('2026-12-07T12:00:00.000Z');
    expect(parseRetryAfter('Mon, 07 Dec 2026 12:01:30 GMT', () => nowMs)).toBe(90);
    expect(parseRetryAfter('Mon, 07 Dec 2026 11:59:00 GMT', () => nowMs)).toBe(0);
    expect(parseRetryAfter('not-a-date', () => nowMs)).toBeUndefined();
  });
});

describe('parsePlanVersion', () => {
  test('parses non-negative integer versions including 0 and ignores invalid headers', () => {
    expect(parsePlanVersion('0')).toBe(0);
    expect(parsePlanVersion(' 42 ')).toBe(42);
    expect(parsePlanVersion('-1')).toBeUndefined();
    expect(parsePlanVersion('4.5')).toBeUndefined();
    expect(parsePlanVersion('v4')).toBeUndefined();
    expect(parsePlanVersion('')).toBeUndefined();
    expect(parsePlanVersion(null)).toBeUndefined();
  });
});

describe('createHttpClient', () => {
  const originalApiUrl = process.env.EXPO_PUBLIC_API_URL;

  afterEach(() => {
    if (originalApiUrl === undefined) {
      delete process.env.EXPO_PUBLIC_API_URL;
    } else {
      process.env.EXPO_PUBLIC_API_URL = originalApiUrl;
    }
  });

  test('reads EXPO_PUBLIC_API_URL directly when baseUrl option is omitted', async () => {
    process.env.EXPO_PUBLIC_API_URL = 'http://127.0.0.1:3000/';
    const fetchFn = jest.fn<HttpFetch>(async () => makeResponse({ status: 200, body: JSON.stringify({ status: 'ok' }) }));
    const client = createHttpClient({ fetchFn });

    expect(client.baseUrl).toBe('http://127.0.0.1:3000');
    const result = await client.get<{ status: string }>('/health');
    expect(fetchFn).toHaveBeenCalledWith('http://127.0.0.1:3000/health', expect.any(Object));
    expect(result).toEqual({ ok: true, status: 200, data: { status: 'ok' } });
  });

  test('does not throw when EXPO_PUBLIC_API_URL is unset and fails requests cleanly', async () => {
    delete process.env.EXPO_PUBLIC_API_URL;
    const fetchFn = jest.fn<HttpFetch>();
    const client = createHttpClient({ fetchFn });

    const result = await client.get('/auth/me', { token: 'abc' });

    expect(client.baseUrl).toBeNull();
    expect(fetchFn).not.toHaveBeenCalled();
    expect(result).toEqual({
      ok: false,
      kind: 'network-error',
      message: expect.any(String),
    });
  });

  test('sends Authorization header when token is given and omits Content-Type on GET and bodyless POST', async () => {
    const calls: { url: string; init: RequestInit }[] = [];
    const fetchFn = jest.fn<HttpFetch>(async (url, init) => {
      calls.push({ url, init: init ?? {} });
      return makeResponse({ status: 204 });
    });
    const client = createHttpClient({ baseUrl: 'http://localhost:3000/', fetchFn });

    await client.get('/auth/me', { token: 'tok-123', headers: { 'Content-Type': 'application/json' } });
    await client.post('/auth/sign-out', { token: 'tok-123' });

    expect(calls[0].url).toBe('http://localhost:3000/auth/me');
    expect(calls[0].init.method).toBe('GET');
    expect(calls[0].init.body).toBeUndefined();
    expect(calls[0].init.headers).toEqual({ Authorization: 'Bearer tok-123' });

    expect(calls[1].url).toBe('http://localhost:3000/auth/sign-out');
    expect(calls[1].init.method).toBe('POST');
    expect(calls[1].init.body).toBeUndefined();
    expect(calls[1].init.headers).toEqual({ Authorization: 'Bearer tok-123' });
  });

  test('sends Content-Type: application/json and serialized JSON when body is present across write methods', async () => {
    const calls: { method: string | undefined; init: RequestInit | undefined }[] = [];
    const fetchFn = jest.fn<HttpFetch>(async (_url, init) => {
      calls.push({ method: init?.method, init });
      return makeResponse({ status: 200, body: JSON.stringify({ ok: true }) });
    });
    const client = createHttpClient({ baseUrl: 'http://localhost:3000', fetchFn });

    const postResult = await client.post<{ ok: boolean }>('/auth/sign-in', {
      body: { email: 'jan@student.pk.edu.pl', password: 'secret-password' },
    });
    await client.put('/items/1', { body: { name: 'a' } });
    await client.patch('/items/1', { body: { name: 'b' } });
    await client.delete('/items/1');

    expect(postResult).toEqual({ ok: true, status: 200, data: { ok: true } });
    expect(calls[0].init?.headers).toEqual({ 'Content-Type': 'application/json' });
    expect(calls[0].init?.body).toBe('{"email":"jan@student.pk.edu.pl","password":"secret-password"}');
    expect(calls[1].method).toBe('PUT');
    expect(calls[2].method).toBe('PATCH');
    expect(calls[3].method).toBe('DELETE');
    expect(calls[3].init?.headers).toEqual({});
  });

  test('handles 204 No Content and extracts ETag, X-Plan-Version, and X-Plan-Hash headers', async () => {
    const fetchFn = jest
      .fn<HttpFetch>()
      .mockResolvedValueOnce(makeResponse({ status: 204 }))
      .mockResolvedValueOnce(
        makeResponse({
          status: 200,
          body: JSON.stringify({ classes: [] }),
          headers: { ETag: '"plan-v2"', 'X-Plan-Version': '2', 'X-Plan-Hash': 'sha256-abc' },
        }),
      );
    const client = createHttpClient({ baseUrl: 'http://localhost:3000', fetchFn });

    const signOutResult = await client.post<void>('/auth/sign-out', { token: 'tok-1' });
    expect(signOutResult).toEqual({ ok: true, status: 204, data: undefined });

    const planResult = await client.get<{ classes: unknown[] }>('/plan');
    expect(planResult).toEqual({
      ok: true,
      status: 200,
      data: { classes: [] },
      etag: '"plan-v2"',
      planVersion: 2,

      planHash: 'sha256-abc',
    });
  });

  test('handles 304 Not Modified as typed success with ETag, X-Plan-Version, and X-Plan-Hash including version 0', async () => {
    const fetchFn = jest
      .fn<HttpFetch>()
      .mockResolvedValueOnce(
        makeResponse({
          status: 304,
          body: '',
          headers: {
            ETag: '"sha256:8c3d"',
            'X-Plan-Version': '4',
            'X-Plan-Hash': 'sha256:8c3d',
          },
        }),
      )
      .mockResolvedValueOnce(
        makeResponse({
          status: 304,
          body: '',
          headers: {
            ETag: '"sha256:000"',
            'X-Plan-Version': '0',
            'X-Plan-Hash': 'sha256:000',
          },
        }),
      );
    const client = createHttpClient({ baseUrl: 'http://localhost:3000', fetchFn });

    const cachedResult = await client.get('/plans/my', {
      token: 'tok-1',
      headers: { 'If-None-Match': 'sha256:8c3d' },
    });
    expect(cachedResult).toEqual({
      ok: true,
      status: 304,
      data: undefined,
      etag: '"sha256:8c3d"',
      planVersion: 4,
      planHash: 'sha256:8c3d',
    });

    const zeroVersionResult = await client.get('/plans/my', {
      token: 'tok-1',
      headers: { 'If-None-Match': 'sha256:000' },
    });
    expect(fetchFn.mock.calls[1][1]?.headers).toEqual({
      'If-None-Match': 'sha256:000',
      Authorization: 'Bearer tok-1',
    });
    expect(zeroVersionResult).toEqual({
      ok: true,
      status: 304,
      data: undefined,
      etag: '"sha256:000"',
      planVersion: 0,
      planHash: 'sha256:000',
    });
  });

  test('ignores malformed X-Plan-Version headers without failing the response', async () => {
    const fetchFn = jest.fn<HttpFetch>().mockResolvedValueOnce(
      makeResponse({
        status: 200,
        body: JSON.stringify({ ok: true }),
        headers: { 'X-Plan-Version': 'invalid-version', 'X-Plan-Hash': 'sha256:ok' },
      }),
    );
    const client = createHttpClient({ baseUrl: 'http://localhost:3000', fetchFn });

    const result = await client.get<{ ok: boolean }>('/plans/my');
    expect(result).toEqual({
      ok: true,
      status: 200,
      data: { ok: true },
      planHash: 'sha256:ok',
    });
    expect(result.ok && result.planVersion).toBeUndefined();
  });
  test('maps 4xx { error } and parses Retry-After header and body fallback', async () => {
    const nowMs = Date.parse('2026-12-07T12:00:00.000Z');
    const fetchFn = jest
      .fn<HttpFetch>()
      .mockResolvedValueOnce(
        makeResponse({
          status: 429,
          body: JSON.stringify({ error: 'too-many-attempts' }),
          headers: { 'Retry-After': '900' },
        }),
      )
      .mockResolvedValueOnce(
        makeResponse({
          status: 429,
          body: JSON.stringify({ error: 'resend-cooldown', retryAfterSeconds: 60 }),
        }),
      )
      .mockResolvedValueOnce(
        makeResponse({
          status: 429,
          body: JSON.stringify({ error: 'too-many-attempts' }),
          headers: { 'Retry-After': 'Mon, 07 Dec 2026 12:02:00 GMT' },
        }),
      );
    const client = createHttpClient({ baseUrl: 'http://localhost:3000', fetchFn, now: () => nowMs });

    expect(await client.post('/auth/sign-in', { body: {} })).toEqual({
      ok: false,
      kind: 'api-error',
      status: 429,
      error: 'too-many-attempts',
      retryAfterSeconds: 900,
      body: { error: 'too-many-attempts' },
    });

    expect(await client.post('/auth/sign-up', { body: {} })).toEqual({
      ok: false,
      kind: 'api-error',
      status: 429,
      error: 'resend-cooldown',
      retryAfterSeconds: 60,
      body: { error: 'resend-cooldown', retryAfterSeconds: 60 },
    });

    expect(await client.post('/auth/verify-email', { body: {} })).toEqual({
      ok: false,
      kind: 'api-error',
      status: 429,
      error: 'too-many-attempts',
      retryAfterSeconds: 120,
      body: { error: 'too-many-attempts' },
    });
  });

  test('maps 5xx internal errors to server-error without throwing', async () => {
    const fetchFn = jest
      .fn<HttpFetch>()
      .mockResolvedValueOnce(makeResponse({ status: 500, body: JSON.stringify({ error: 'internal' }) }))
      .mockResolvedValueOnce(makeResponse({ status: 503, body: 'Service Unavailable', headers: { 'Retry-After': '30' } }));
    const client = createHttpClient({ baseUrl: 'http://localhost:3000', fetchFn });

    expect(await client.post('/auth/sign-up', { body: {} })).toEqual({
      ok: false,
      kind: 'server-error',
      status: 500,
      error: 'internal',
    });

    expect(await client.get('/health')).toEqual({
      ok: false,
      kind: 'server-error',
      status: 503,
      retryAfterSeconds: 30,
    });
  });

  test('maps malformed or non-JSON responses to invalid-response without throwing', async () => {
    const fetchFn = jest
      .fn<HttpFetch>()
      .mockResolvedValueOnce(makeResponse({ status: 200, body: '<html>oops</html>' }))
      .mockResolvedValueOnce(makeResponse({ status: 200, body: '' }))
      .mockResolvedValueOnce(makeResponse({ status: 400, body: 'Bad Request' }))
      .mockResolvedValueOnce(makeResponse({ status: 400, body: JSON.stringify({ message: 'missing error field' }) }));
    const client = createHttpClient({ baseUrl: 'http://localhost:3000', fetchFn });

    expect(await client.get('/auth/me', { token: 't' })).toEqual({
      ok: false,
      kind: 'invalid-response',
      status: 200,
      message: expect.any(String),
    });
    expect(await client.get('/auth/me', { token: 't' })).toEqual({
      ok: false,
      kind: 'invalid-response',
      status: 200,
      message: expect.any(String),
    });
    expect(await client.post('/auth/sign-in', { body: {} })).toEqual({
      ok: false,
      kind: 'invalid-response',
      status: 400,
      message: expect.any(String),
    });
    expect(await client.post('/auth/sign-in', { body: {} })).toEqual({
      ok: false,
      kind: 'invalid-response',
      status: 400,
      message: expect.any(String),
    });
  });

  test('maps rejected fetch calls and unserializable bodies to network-error without throwing', async () => {
    const fetchFn = jest.fn<HttpFetch>().mockRejectedValue(new TypeError('Network request failed'));
    const client = createHttpClient({ baseUrl: 'http://localhost:3000', fetchFn });

    expect(await client.get('/health')).toEqual({
      ok: false,
      kind: 'network-error',
      message: 'Network request failed',
    });

    const circular: Record<string, unknown> = {};
    circular.self = circular;
    expect(await client.post('/auth/sign-in', { body: circular })).toEqual({
      ok: false,
      kind: 'network-error',
      message: 'Request body could not be serialized as JSON',
    });
  });

  test('aborts timed-out requests with AbortController and returns timeout', async () => {
    jest.useFakeTimers();
    try {
      const fetchFn = jest.fn<HttpFetch>((_url, init) => {
        return new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            const abortError = new Error('The operation was aborted');
            abortError.name = 'AbortError';
            reject(abortError);
          });
        });
      });
      const client = createHttpClient({ baseUrl: 'http://localhost:3000', fetchFn, timeoutMs: 250 });

      const promise = client.get('/health');
      jest.advanceTimersByTime(250);
      const result = await promise;

      expect(result).toEqual({
        ok: false,
        kind: 'timeout',
        message: 'Request timed out',
      });
    } finally {
      jest.useRealTimers();
    }
  });

  test('maps external abort signals to network-error without calling fetch when already aborted', async () => {
    const controller = new AbortController();
    controller.abort();
    const fetchFn = jest.fn<HttpFetch>();
    const client = createHttpClient({ baseUrl: 'http://localhost:3000', fetchFn });

    const result = await client.get('/health', { signal: controller.signal });

    expect(fetchFn).not.toHaveBeenCalled();
    expect(result).toEqual({
      ok: false,
      kind: 'network-error',
      message: 'Request was aborted',
    });
  });

  test('invokes onUnauthorized for authenticated 401 or unauthorized error without throwing if hook throws', async () => {
    const onUnauthorized = jest.fn<NonNullable<HttpClientOptions['onUnauthorized']>>().mockRejectedValueOnce(new Error('boom'));
    const fetchFn = jest
      .fn<HttpFetch>()
      .mockResolvedValueOnce(makeResponse({ status: 401, body: JSON.stringify({ error: 'invalid-credentials' }) }))
      .mockResolvedValueOnce(makeResponse({ status: 401, body: JSON.stringify({ error: 'unauthorized' }) }));
    const client = createHttpClient({
      baseUrl: 'http://localhost:3000',
      fetchFn,
      onUnauthorized,
    });

    const badLogin = await client.post('/auth/sign-in', { body: { email: 'a@pk.edu.pl', password: 'wrong' } });
    expect(badLogin).toEqual({
      ok: false,
      kind: 'api-error',
      status: 401,
      error: 'invalid-credentials',
      body: { error: 'invalid-credentials' },
    });
    expect(onUnauthorized).not.toHaveBeenCalled();

    const expiredSession = await client.get('/auth/me', { token: 'stale-token' });
    expect(expiredSession).toEqual({
      ok: false,
      kind: 'api-error',
      status: 401,
      error: 'unauthorized',
      body: { error: 'unauthorized' },
    });
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
    expect(onUnauthorized).toHaveBeenCalledWith({ path: '/auth/me', error: 'unauthorized' });
  });

  test('rejects absolute paths outside the configured base URL', async () => {
    const fetchFn = jest.fn<HttpFetch>();
    const client = createHttpClient({ baseUrl: 'http://localhost:3000', fetchFn });

    const result = await client.get('https://evil.example/steal', { token: 'secret-token' });

    expect(fetchFn).not.toHaveBeenCalled();
    expect(result).toEqual({
      ok: false,
      kind: 'network-error',
      message: expect.any(String),
    });
  });

  test('requires HTTPS for passwords and tokens in production builds while keeping HTTPS intact', async () => {
    const fetchFn = jest.fn<HttpFetch>(async () => makeResponse({ status: 204 }));
    const prodHttps = createHttpClient({ baseUrl: 'https://api.thegoodplanner.pl', fetchFn, isProduction: true });
    await expect(prodHttps.post('/auth/sign-out', { token: 'bearer-tok' })).resolves.toEqual({
      ok: true,
      status: 204,
      data: undefined,
    });
    expect(fetchFn).toHaveBeenCalledTimes(1);

    const prodHttpLoopback = createHttpClient({ baseUrl: 'http://localhost:3000', fetchFn, isProduction: true });
    const prodHttpLan = createHttpClient({ baseUrl: 'http://192.168.1.42:3000', fetchFn, isProduction: true });

    for (const req of [
      () => prodHttpLoopback.get('/auth/me', { token: 'tok-1' }),
      () => prodHttpLoopback.get('/auth/me', { headers: { Authorization: 'Bearer tok-1' } }),
      () => prodHttpLoopback.post('/auth/sign-in', { body: { email: 'a@pk.edu.pl', password: 'secret' } }),
      () => prodHttpLan.post('/auth/password-reset/confirm', { body: { email: 'a@pk.edu.pl', code: '123456', newPassword: 'secret' } }),
    ]) {
      const result = await req();
      expect(result).toEqual({
        ok: false,
        kind: 'network-error',
        message: expect.stringContaining('HTTPS'),
      });
    }
    expect(fetchFn).toHaveBeenCalledTimes(1);

    await expect(prodHttpLoopback.get('/health')).resolves.toEqual({
      ok: true,
      status: 204,
      data: undefined,
    });
    expect(fetchFn).toHaveBeenCalledTimes(2);
  });

  test('allows explicit http://192.168.x.x:3000 and loopback for credentials only in dev builds', async () => {
    const fetchFn = jest.fn<HttpFetch>(async () => makeResponse({ status: 200, body: JSON.stringify({ ok: true }) }));

    const devLan = createHttpClient({ baseUrl: 'http://192.168.15.20:3000', fetchFn, isProduction: false });
    await expect(devLan.post('/auth/sign-in', { body: { email: 'a@pk.edu.pl', password: 'secret' } })).resolves.toEqual({
      ok: true,
      status: 200,
      data: { ok: true },
    });
    expect(fetchFn).toHaveBeenCalledTimes(1);

    const devWrongPort = createHttpClient({ baseUrl: 'http://192.168.15.20:4000', fetchFn, isProduction: false });
    await expect(devWrongPort.get('/auth/me', { token: 'tok-1' })).resolves.toEqual({
      ok: false,
      kind: 'network-error',
      message: expect.any(String),
    });

    const devPublicHttp = createHttpClient({ baseUrl: 'http://api.example.com', fetchFn, isProduction: false });
    await expect(devPublicHttp.post('/auth/sign-in', { body: { email: 'a@pk.edu.pl', password: 'secret' } })).resolves.toEqual({
      ok: false,
      kind: 'network-error',
      message: expect.any(String),
    });
    expect(fetchFn).toHaveBeenCalledTimes(1);
    expect(fetchFn).toHaveBeenCalledWith(
      'http://192.168.15.20:3000/auth/sign-in',
      expect.objectContaining({ redirect: 'error' }),
    );
  });
});
