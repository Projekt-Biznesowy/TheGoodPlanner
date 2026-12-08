import { describe, expect, jest, test } from '@jest/globals';

import { INITIAL_CHOICE } from '@/data/groups';
import {
  type AuthHttpProfile,
  createAuthHttp,
  deriveNameFromEmail,
} from '@/services/auth-http';
import type { AuthSession } from '@/services/auth-types';
import { createHttpClient, type HttpClient, type HttpFetch, type HttpResult } from '@/services/http-client';
import { createPendingVerificationStore } from '@/state/pending-verification';

function createStubHttpClient(
  handler: (method: 'GET' | 'POST', path: string, options?: { body?: unknown; token?: string }) => Promise<HttpResult<unknown>>,
): {
  client: HttpClient;
  calls: { method: 'GET' | 'POST'; path: string; body?: unknown; token?: string }[];
} {
  const calls: { method: 'GET' | 'POST'; path: string; body?: unknown; token?: string }[] = [];
  const client: HttpClient = {
    baseUrl: 'http://127.0.0.1:3000',
    async request<T = unknown>(options: Parameters<HttpClient['request']>[0]): Promise<HttpResult<T>> {
      const method = options.method ?? 'GET';
      if (method !== 'GET' && method !== 'POST') {
        throw new Error(`Unexpected ${method}`);
      }
      calls.push({ method, path: options.path, body: options.body, token: options.token });
      return (await handler(method, options.path, { body: options.body, token: options.token })) as HttpResult<T>;
    },
    async get<T = unknown>(
      path: string,
      options?: Parameters<HttpClient['get']>[1],
    ): Promise<HttpResult<T>> {
      calls.push({ method: 'GET', path, token: options?.token });
      return (await handler('GET', path, { token: options?.token })) as HttpResult<T>;
    },
    async post<T = unknown>(
      path: string,
      options?: Parameters<HttpClient['post']>[1],
    ): Promise<HttpResult<T>> {
      calls.push({ method: 'POST', path, body: options?.body, token: options?.token });
      return (await handler('POST', path, { body: options?.body, token: options?.token })) as HttpResult<T>;
    },
    async put() {
      throw new Error('Unexpected PUT');
    },
    async patch() {
      throw new Error('Unexpected PATCH');
    },
    async delete() {
      throw new Error('Unexpected DELETE');
    },
  };
  return { client, calls };
}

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

describe('deriveNameFromEmail', () => {
  test('formats dotted, underscored, hyphenated, and tagged e-mail local parts', () => {
    expect(deriveNameFromEmail('jan.kowalski@student.pk.edu.pl')).toBe('Jan Kowalski');
    expect(deriveNameFromEmail('  ANNA_NOWAK-pk+test@pk.edu.pl  ')).toBe('Anna Nowak Pk');
    expect(deriveNameFromEmail('admin@pk.edu.pl')).toBe('Admin');
    expect(deriveNameFromEmail('@pk.edu.pl')).toBe('Użytkownik');
  });
});

describe('createAuthHttp', () => {
  test('omits signInDemo so demo shortcuts stay disabled on backend builds', () => {
    const { client } = createStubHttpClient(async () => ({ ok: true, status: 200, data: {} }));
    const service = createAuthHttp(client);

    expect('signInDemo' in service).toBe(false);
    expect(service.signInDemo).toBeUndefined();
  });

  test('signUp sends only normalized email and password and maps 201 and all error unions', async () => {
    const { client, calls } = createStubHttpClient(async () => ({
      ok: true,
      status: 201,
      data: {
        status: 'pending-verification',
        email: 'jan.kowalski@student.pk.edu.pl',
        role: 'student',
        expiresInSeconds: 900,
        resendAfterSeconds: 60,
      },
    }));
    const service = createAuthHttp(client);

    const success = await service.signUp({
      name: 'Jan Kowalski',
      email: '  Jan.Kowalski@Student.PK.EDU.PL ',
      password: 'strong-password-10',
      field: 'Informatyka, I st., rok 1',
    });

    expect(calls).toEqual([
      {
        method: 'POST',
        path: '/auth/sign-up',
        body: { email: 'jan.kowalski@student.pk.edu.pl', password: 'strong-password-10' },
        token: undefined,
      },
    ]);
    expect(success).toEqual({
      ok: true,
      status: 'pending-verification',
      email: 'jan.kowalski@student.pk.edu.pl',
      role: 'student',
      expiresInSeconds: 900,
      resendAfterSeconds: 60,
    });

    const failureCases: [HttpResult<unknown>, unknown][] = [
      [{ ok: false, kind: 'api-error', status: 400, error: 'unsupported-domain' }, { ok: false, error: 'unsupported-domain' }],
      [{ ok: false, kind: 'api-error', status: 409, error: 'email-taken' }, { ok: false, error: 'email-taken' }],
      [{ ok: false, kind: 'api-error', status: 400, error: 'invalid-input' }, { ok: false, error: 'invalid-input' }],
      [
        { ok: false, kind: 'api-error', status: 429, error: 'resend-cooldown', retryAfterSeconds: 45 },
        { ok: false, error: 'resend-cooldown', retryAfterSeconds: 45 },
      ],
      [
        { ok: false, kind: 'api-error', status: 429, error: 'resend-cooldown' },
        { ok: false, error: 'resend-cooldown', retryAfterSeconds: 0 },
      ],
      [{ ok: false, kind: 'api-error', status: 403, error: 'unexpected-error' }, { ok: false, error: 'server-error' }],
      [{ ok: false, kind: 'network-error', message: 'offline' }, { ok: false, error: 'network-error' }],
      [{ ok: false, kind: 'timeout', message: 'timed out' }, { ok: false, error: 'network-error' }],
      [{ ok: false, kind: 'server-error', status: 500, error: 'internal' }, { ok: false, error: 'server-error' }],
      [{ ok: false, kind: 'invalid-response', status: 201, message: 'bad json' }, { ok: false, error: 'server-error' }],
      [{ ok: true, status: 201, data: { status: 'pending-verification', email: 'a@b.pl', role: 'admin' } }, { ok: false, error: 'server-error' }],
    ];

    for (const [httpResult, expected] of failureCases) {
      const { client: errClient } = createStubHttpClient(async () => httpResult);
      const errService = createAuthHttp(errClient);
      await expect(
        errService.signUp({ name: 'Jan', email: 'jan@student.pk.edu.pl', password: 'strong-password-10', field: null }),
      ).resolves.toEqual(expected);
    }

    await expect(
      service.signUp({ name: 'Jan', email: '   ', password: 'strong-password-10', field: null }),
    ).resolves.toEqual({ ok: false, error: 'invalid-input' });
  });

  test('verifyEmail sends password, hydrates pending name/field, falls back to local-part, and maps all errors', async () => {
    const pendingStore = createPendingVerificationStore();
    pendingStore.set('jan.kowalski@student.pk.edu.pl', {
      password: 'strong-password-10',
      name: 'Jan Kowalski',
      field: 'Informatyka, I st., rok 2',
    });

    const { client, calls } = createStubHttpClient(async () => ({
      ok: true,
      status: 200,
      data: {
        token: 'tok-verified-1',
        user: { id: 'u-1', email: 'jan.kowalski@student.pk.edu.pl', role: 'student' },
      },
    }));

    const storedProfiles = new Map<string, AuthHttpProfile>();
    const service = createAuthHttp(client, {
      getPendingVerification: (email) => pendingStore.get(email),
      loadProfile: async (userId) => storedProfiles.get(userId) ?? null,
      saveProfile: async (userId, profile) => {
        storedProfiles.set(userId, profile);
      },
    });

    await expect(
      service.verifyEmail({ email: 'jan.kowalski@student.pk.edu.pl', code: '123456' }),
    ).resolves.toEqual({ ok: false, error: 'invalid-input' });
    expect(calls).toHaveLength(0);

    const verified = await service.verifyEmail({
      email: '  JAN.KOWALSKI@student.pk.edu.pl ',
      code: '123 456',
      password: 'strong-password-10',
    });

    expect(calls).toEqual([
      {
        method: 'POST',
        path: '/auth/verify-email',
        body: {
          email: 'jan.kowalski@student.pk.edu.pl',
          code: '123456',
          password: 'strong-password-10',
        },
        token: undefined,
      },
    ]);
    expect(verified).toEqual({
      ok: true,
      session: {
        token: 'tok-verified-1',
        user: {
          id: 'u-1',
          role: 'student',
          name: 'Jan Kowalski',
          email: 'jan.kowalski@student.pk.edu.pl',
          field: 'Informatyka, I st., rok 2',
          groups: null,
        },
      },
    });
    expect(storedProfiles.get('u-1')).toEqual({
      name: 'Jan Kowalski',
      field: 'Informatyka, I st., rok 2',
      groups: null,
    });

    const { client: reloadClient } = createStubHttpClient(async () => ({
      ok: true,
      status: 200,
      data: {
        token: 'tok-verified-2',
        user: { id: 'u-2', email: 'anna.nowak@pk.edu.pl', role: 'lecturer' },
      },
    }));
    const reloadService = createAuthHttp(reloadClient, {
      getPendingVerification: () => null,
      loadProfile: async () => null,
      saveProfile: async () => {},
    });
    await expect(
      reloadService.verifyEmail({ email: 'anna.nowak@pk.edu.pl', code: '654321', password: 'strong-password-10' }),
    ).resolves.toEqual({
      ok: true,
      session: {
        token: 'tok-verified-2',
        user: {
          id: 'u-2',
          role: 'lecturer',
          name: 'Anna Nowak',
          email: 'anna.nowak@pk.edu.pl',
          field: null,
          groups: null,
        },
      },
    });

    const errorCases: [HttpResult<unknown>, unknown][] = [
      [{ ok: false, kind: 'api-error', status: 400, error: 'invalid-code' }, { ok: false, error: 'invalid-code' }],
      [{ ok: false, kind: 'api-error', status: 400, error: 'code-expired' }, { ok: false, error: 'code-expired' }],
      [{ ok: false, kind: 'api-error', status: 400, error: 'code-blocked' }, { ok: false, error: 'code-blocked' }],
      [{ ok: false, kind: 'api-error', status: 400, error: 'invalid-input' }, { ok: false, error: 'invalid-input' }],
      [
        { ok: false, kind: 'api-error', status: 429, error: 'too-many-attempts', retryAfterSeconds: 300 },
        { ok: false, error: 'too-many-attempts', retryAfterSeconds: 300 },
      ],
      [{ ok: false, kind: 'api-error', status: 429, error: 'too-many-attempts' }, { ok: false, error: 'too-many-attempts' }],
      [{ ok: false, kind: 'timeout', message: 'timeout' }, { ok: false, error: 'network-error' }],
      [{ ok: false, kind: 'server-error', status: 500 }, { ok: false, error: 'server-error' }],
      [{ ok: true, status: 200, data: { token: 't' } }, { ok: false, error: 'server-error' }],
    ];

    for (const [httpResult, expected] of errorCases) {
      const { client: errClient } = createStubHttpClient(async () => httpResult);
      const errService = createAuthHttp(errClient, { getPendingVerification: () => null });
      await expect(
        errService.verifyEmail({ email: 'jan@student.pk.edu.pl', code: '123456', password: 'strong-password-10' }),
      ).resolves.toEqual(expected);
    }
  });

  test('resendCode and requestPasswordReset map 200 responses and 400/429/transport errors', async () => {
    const { client, calls } = createStubHttpClient(async (_method, path) => {
      if (path === '/auth/resend-code') {
        return {
          ok: true,
          status: 200,
          data: { email: 'jan@student.pk.edu.pl', expiresInSeconds: 900, resendAfterSeconds: 60 },
        };
      }
      return {
        ok: false,
        kind: 'api-error',
        status: 429,
        error: 'resend-cooldown',
        retryAfterSeconds: 86400,
      };
    });

    const service = createAuthHttp(client);
    const resent = await service.resendCode({ email: '  JAN@student.pk.edu.pl ', purpose: 'email-verify' });
    const resetReq = await service.requestPasswordReset('JAN@student.pk.edu.pl');

    expect(calls).toEqual([
      {
        method: 'POST',
        path: '/auth/resend-code',
        body: { email: 'jan@student.pk.edu.pl', purpose: 'email-verify' },
        token: undefined,
      },
      {
        method: 'POST',
        path: '/auth/password-reset/request',
        body: { email: 'jan@student.pk.edu.pl' },
        token: undefined,
      },
    ]);
    expect(resent).toEqual({
      ok: true,
      email: 'jan@student.pk.edu.pl',
      expiresInSeconds: 900,
      resendAfterSeconds: 60,
    });
    expect(resetReq).toEqual({
      ok: false,
      error: 'resend-cooldown',
      retryAfterSeconds: 86400,
    });

    const { client: badPayloadClient } = createStubHttpClient(async () => ({
      ok: true,
      status: 200,
      data: { email: 'jan@student.pk.edu.pl', expiresInSeconds: 0, resendAfterSeconds: 60 },
    }));
    await expect(createAuthHttp(badPayloadClient).requestPasswordReset('jan@student.pk.edu.pl')).resolves.toEqual({
      ok: false,
      error: 'server-error',
    });

    const { client: badInputClient } = createStubHttpClient(async () => ({
      ok: false,
      kind: 'api-error',
      status: 400,
      error: 'invalid-input',
    }));
    await expect(
      createAuthHttp(badInputClient).resendCode({ email: 'jan@student.pk.edu.pl', purpose: 'email-verify' }),
    ).resolves.toEqual({ ok: false, error: 'invalid-input' });
    await expect(createAuthHttp(badInputClient).requestPasswordReset('jan@student.pk.edu.pl')).resolves.toEqual({
      ok: false,
      error: 'invalid-input',
    });

    const { client: networkClient } = createStubHttpClient(async () => ({
      ok: false,
      kind: 'network-error',
      message: 'down',
    }));
    await expect(
      createAuthHttp(networkClient).resendCode({ email: 'jan@student.pk.edu.pl', purpose: 'password-reset' }),
    ).resolves.toEqual({ ok: false, error: 'network-error' });
  });

  test('confirmPasswordReset maps { ok: true } and all code/rate-limit/transport errors', async () => {
    const { client, calls } = createStubHttpClient(async () => ({
      ok: true,
      status: 200,
      data: { ok: true },
    }));

    const result = await createAuthHttp(client).confirmPasswordReset({
      email: ' Jan@Student.PK.EDU.PL ',
      code: '123-456',
      newPassword: 'new-strong-password',
    });

    expect(calls).toEqual([
      {
        method: 'POST',
        path: '/auth/password-reset/confirm',
        body: { email: 'jan@student.pk.edu.pl', code: '123456', newPassword: 'new-strong-password' },
        token: undefined,
      },
    ]);
    expect(result).toEqual({ ok: true });

    const errorCases: [HttpResult<unknown>, unknown][] = [
      [{ ok: true, status: 200, data: { ok: false } }, { ok: false, error: 'server-error' }],
      [{ ok: false, kind: 'api-error', status: 400, error: 'invalid-code' }, { ok: false, error: 'invalid-code' }],
      [{ ok: false, kind: 'api-error', status: 400, error: 'code-expired' }, { ok: false, error: 'code-expired' }],
      [{ ok: false, kind: 'api-error', status: 400, error: 'code-blocked' }, { ok: false, error: 'code-blocked' }],
      [{ ok: false, kind: 'api-error', status: 400, error: 'invalid-input' }, { ok: false, error: 'invalid-input' }],
      [
        { ok: false, kind: 'api-error', status: 429, error: 'too-many-attempts', retryAfterSeconds: 420 },
        { ok: false, error: 'too-many-attempts', retryAfterSeconds: 420 },
      ],
      [{ ok: false, kind: 'network-error', message: 'offline' }, { ok: false, error: 'network-error' }],
      [{ ok: false, kind: 'invalid-response', status: 200, message: 'bad json' }, { ok: false, error: 'server-error' }],
    ];

    for (const [httpResult, expected] of errorCases) {
      const { client: errClient } = createStubHttpClient(async () => httpResult);
      await expect(
        createAuthHttp(errClient).confirmPasswordReset({
          email: 'jan@student.pk.edu.pl',
          code: '123456',
          newPassword: 'new-strong-password',
        }),
      ).resolves.toEqual(expected);
    }
  });

  test('saveGroupChoice keeps plan groups and blank codes, and the stored copy shares nothing with the caller', async () => {
    const profileStore = new Map<string, AuthHttpProfile>();
    const pendingStore = createPendingVerificationStore();
    pendingStore.set('ola.nowak@student.pk.edu.pl', {
      password: 'strong-password-10',
      name: 'Ola Nowak',
      field: 'Informatyka, I st. sem. 1',
    });
    const { client } = createStubHttpClient(async (_method, path) =>
      path === '/auth/verify-email' || path === '/auth/sign-in'
        ? {
            ok: true,
            status: 200,
            data: { token: 'tok-9', user: { id: 'u-9', email: 'ola.nowak@student.pk.edu.pl', role: 'student' } },
          }
        : { ok: true, status: 204, data: undefined },
    );
    const service = createAuthHttp(client, {
      getPendingVerification: (email) => pendingStore.get(email),
      loadProfile: async (id) => profileStore.get(id) ?? null,
      saveProfile: async (id, profile) => {
        profileStore.set(id, profile);
      },
    });
    await service.verifyEmail({ email: 'ola.nowak@student.pk.edu.pl', code: '123456', password: 'strong-password-10' });

    const choice = {
      field: 'Informatyka, I st. sem. 1',
      deanGroup: 'GL3',
      lab: '',
      exercise: '',
      plan: { cohortId: 'inf-1', groups: [{ code: 'GL3', kind: 'dean' as const, label: 'GL3' }] },
    };
    const expected = JSON.parse(JSON.stringify(choice));
    const saved = await service.saveGroupChoice('u-9', choice);
    choice.plan.groups[0].code = 'GL4';
    saved.groups!.plan!.groups[0].label = 'zmienione';

    expect(profileStore.get('u-9')?.groups).toEqual(expected);
    const signedIn = await service.signIn('ola.nowak@student.pk.edu.pl', 'strong-password-10');
    expect(signedIn.ok && signedIn.session.user.groups).toEqual(expected);
  });

  test('signIn maps session, restores locally persisted profile across sign-out, and maps all errors', async () => {
    const profileStore = new Map<string, AuthHttpProfile>();
    const pendingStore = createPendingVerificationStore();
    pendingStore.set('jan.kowalski@student.pk.edu.pl', {
      password: 'strong-password-10',
      name: 'Jan Kowalski',
      field: INITIAL_CHOICE.field,
    });

    const { client: firstClient } = createStubHttpClient(async (_method, path) => {
      if (path === '/auth/verify-email') {
        return {
          ok: true,
          status: 200,
          data: { token: 'tok-1', user: { id: 'u-1', email: 'jan.kowalski@student.pk.edu.pl', role: 'student' } },
        };
      }
      return { ok: true, status: 204, data: undefined };
    });

    const firstService = createAuthHttp(firstClient, {
      getPendingVerification: (email) => pendingStore.get(email),
      loadProfile: async (id) => profileStore.get(id) ?? null,
      saveProfile: async (id, profile) => {
        profileStore.set(id, profile);
      },
    });

    await firstService.verifyEmail({
      email: 'jan.kowalski@student.pk.edu.pl',
      code: '123456',
      password: 'strong-password-10',
    });
    const afterGroups = await firstService.saveGroupChoice('u-1', INITIAL_CHOICE);
    expect(afterGroups.groups).toEqual(INITIAL_CHOICE);
    await expect(firstService.signOut('tok-1')).resolves.toEqual({ ok: true });

    const { client: secondClient } = createStubHttpClient(async () => ({
      ok: true,
      status: 200,
      data: { token: 'tok-2', user: { id: 'u-1', email: 'jan.kowalski@student.pk.edu.pl', role: 'starosta' } },
    }));
    const restartedService = createAuthHttp(secondClient, {
      getPendingVerification: () => null,
      loadProfile: async (id) => profileStore.get(id) ?? null,
      saveProfile: async (id, profile) => {
        profileStore.set(id, profile);
      },
    });

    const signedIn = await restartedService.signIn('  JAN.kowalski@student.pk.edu.pl ', 'strong-password-10');
    expect(signedIn).toEqual({
      ok: true,
      session: {
        token: 'tok-2',
        user: {
          id: 'u-1',
          role: 'starosta',
          name: 'Jan Kowalski',
          email: 'jan.kowalski@student.pk.edu.pl',
          field: INITIAL_CHOICE.field,
          groups: INITIAL_CHOICE,
        },
      },
    });

    await expect(restartedService.signIn('   ', 'pw')).resolves.toEqual({ ok: false, error: 'invalid-input' });
    await expect(restartedService.signIn('jan@student.pk.edu.pl', '')).resolves.toEqual({
      ok: false,
      error: 'invalid-input',
    });

    const errorCases: [HttpResult<unknown>, unknown][] = [
      [{ ok: false, kind: 'api-error', status: 401, error: 'invalid-credentials' }, { ok: false, error: 'invalid-credentials' }],
      [{ ok: false, kind: 'api-error', status: 403, error: 'unverified' }, { ok: false, error: 'unverified' }],
      [{ ok: false, kind: 'api-error', status: 400, error: 'invalid-input' }, { ok: false, error: 'invalid-input' }],
      [
        { ok: false, kind: 'api-error', status: 429, error: 'too-many-attempts', retryAfterSeconds: 900 },
        { ok: false, error: 'too-many-attempts', retryAfterSeconds: 900 },
      ],
      [{ ok: false, kind: 'api-error', status: 418, error: 'teapot' }, { ok: false, error: 'server-error' }],
      [{ ok: false, kind: 'timeout', message: 'timed out' }, { ok: false, error: 'network-error' }],
      [{ ok: false, kind: 'server-error', status: 503 }, { ok: false, error: 'server-error' }],
      [{ ok: true, status: 200, data: { token: 't', user: { id: 'u-1', email: 'a@pk.edu.pl', role: 'bad-role' } } }, { ok: false, error: 'server-error' }],
    ];

    for (const [httpResult, expected] of errorCases) {
      const { client: errClient } = createStubHttpClient(async () => httpResult);
      await expect(createAuthHttp(errClient).signIn('jan@student.pk.edu.pl', 'strong-password-10')).resolves.toEqual(
        expected,
      );
    }
  });

  test('getCurrentUser wraps bare /auth/me payload with profileSource minimal and maps 401/transport errors', async () => {
    const { client, calls } = createStubHttpClient(async () => ({
      ok: true,
      status: 200,
      data: { id: 'u-3', email: 'marek.zielinski@student.pk.edu.pl', role: 'starosta' },
    }));
    const service = createAuthHttp(client, {
      loadProfile: async () => null,
    });

    await expect(service.getCurrentUser('   ')).resolves.toEqual({ ok: false, error: 'unauthorized' });
    expect(calls).toHaveLength(0);

    const me = await service.getCurrentUser('tok-me-1');
    expect(calls).toEqual([{ method: 'GET', path: '/auth/me', token: 'tok-me-1' }]);
    expect(me).toEqual({
      ok: true,
      profileSource: 'minimal',
      user: {
        id: 'u-3',
        role: 'starosta',
        name: 'Marek Zielinski',
        email: 'marek.zielinski@student.pk.edu.pl',
        field: null,
        groups: null,
      },
    });

    const { client: unauthClient } = createStubHttpClient(async () => ({
      ok: false,
      kind: 'api-error',
      status: 401,
      error: 'unauthorized',
    }));
    await expect(createAuthHttp(unauthClient).getCurrentUser('expired')).resolves.toEqual({
      ok: false,
      error: 'unauthorized',
    });

    const { client: offlineClient } = createStubHttpClient(async () => ({
      ok: false,
      kind: 'network-error',
      message: 'offline',
    }));
    await expect(createAuthHttp(offlineClient).getCurrentUser('tok')).resolves.toEqual({
      ok: false,
      error: 'network-error',
    });

    const { client: brokenClient } = createStubHttpClient(async () => ({
      ok: true,
      status: 200,
      data: { user: { id: 'u-3', email: 'a@pk.edu.pl', role: 'student' } },
    }));
    await expect(createAuthHttp(brokenClient).getCurrentUser('tok')).resolves.toEqual({
      ok: false,
      error: 'server-error',
    });
  });

  test('saveGroupChoice supports restarted session fallback, defensive copies, and rejects unknown users', async () => {
    const storedSession: AuthSession = {
      token: 'tok-restored',
      user: {
        id: 'u-restored',
        role: 'student',
        name: 'Kasia Wiśniewska',
        email: 'kasia.w@student.pk.edu.pl',
        field: null,
        groups: null,
      },
    };
    const savedProfiles = new Map<string, AuthHttpProfile>();
    const { client } = createStubHttpClient(async () => ({ ok: true, status: 200, data: {} }));
    const service = createAuthHttp(client, {
      loadCurrentSession: async () => storedSession,
      loadProfile: async (id) => savedProfiles.get(id) ?? null,
      saveProfile: async (id, profile) => {
        savedProfiles.set(id, profile);
      },
    });

    const choice = { ...INITIAL_CHOICE, lab: 'L2' };
    const updated = await service.saveGroupChoice('u-restored', choice);
    choice.lab = 'L9';

    expect(updated).toEqual({
      ...storedSession.user,
      field: INITIAL_CHOICE.field,
      groups: { ...INITIAL_CHOICE, lab: 'L2' },
    });
    expect(savedProfiles.get('u-restored')?.groups?.lab).toBe('L2');

    await expect(service.saveGroupChoice('u-unknown', INITIAL_CHOICE)).rejects.toThrow('Unknown user u-unknown');
  });

  test('saveGroupChoice merges active session profile when getCurrentUser only cached a derived fallback name', async () => {
    const activeSession: AuthSession = {
      token: 'tok-active-1',
      user: {
        id: 'u-1',
        role: 'student',
        name: 'Jan Kowalski',
        email: 's123456@student.pk.edu.pl',
        field: INITIAL_CHOICE.field,
        groups: null,
      },
    };
    const savedProfiles = new Map<string, AuthHttpProfile>();
    const { client } = createStubHttpClient(async () => ({
      ok: true,
      status: 200,
      data: { id: 'u-1', email: 's123456@student.pk.edu.pl', role: 'starosta' },
    }));
    const service = createAuthHttp(client, {
      loadCurrentSession: async () => activeSession,
      loadProfile: async (id) => savedProfiles.get(id) ?? null,
      saveProfile: async (id, profile) => {
        savedProfiles.set(id, profile);
      },
    });

    const refreshed = await service.getCurrentUser('tok-active-1');
    expect(refreshed.ok).toBe(true);
    if (refreshed.ok) {
      expect(refreshed.user.name).toBe('S123456');
      expect(refreshed.user.role).toBe('starosta');
    }

    const updated = await service.saveGroupChoice('u-1', { ...INITIAL_CHOICE, lab: 'L3' });
    expect(updated).toEqual({
      id: 'u-1',
      role: 'starosta',
      name: 'Jan Kowalski',
      email: 's123456@student.pk.edu.pl',
      field: INITIAL_CHOICE.field,
      groups: { ...INITIAL_CHOICE, lab: 'L3' },
    });
    expect(savedProfiles.get('u-1')).toEqual({
      name: 'Jan Kowalski',
      field: INITIAL_CHOICE.field,
      groups: { ...INITIAL_CHOICE, lab: 'L3' },
    });
  });

  test('saveGroupChoice reads latest knownUsersById role after loadCurrentSession settles', async () => {
    let resolveSession!: (session: AuthSession | null) => void;
    const { client } = createStubHttpClient(async () => ({
      ok: true,
      status: 200,
      data: { id: 'u-1', email: 'jan.k@student.pk.edu.pl', role: 'starosta' },
    }));
    const service = createAuthHttp(client, {
      loadCurrentSession: () =>
        new Promise((resolve) => {
          resolveSession = resolve;
        }),
      loadProfile: async () => null,
      saveProfile: async () => {},
    });

    const savePromise = service.saveGroupChoice('u-1', INITIAL_CHOICE);
    await service.getCurrentUser('tok-1');
    resolveSession({
      token: 'tok-1',
      user: {
        id: 'u-1',
        role: 'student',
        name: 'Jan Kowalski',
        email: 'jan.k@student.pk.edu.pl',
        field: null,
        groups: null,
      },
    });

    const updated = await savePromise;
    expect(updated.role).toBe('starosta');
    expect(updated.name).toBe('Jan Kowalski');
  });

  test('readProfile does not overwrite newer writeProfile cache with slower loadProfile result', async () => {
    let resolveLoad!: (profile: AuthHttpProfile | null) => void;
    let notifyLoadStarted!: () => void;
    const loadStarted = new Promise<void>((resolve) => {
      notifyLoadStarted = resolve;
    });
    let loadCalls = 0;
    const { client } = createStubHttpClient(async (_method, path) => {
      if (path === '/auth/me') {
        return {
          ok: true,
          status: 200,
          data: { id: 'u-1', email: 'jan.k@student.pk.edu.pl', role: 'student' },
        };
      }
      return {
        ok: true,
        status: 200,
        data: { token: 'tok-1', user: { id: 'u-1', email: 'jan.k@student.pk.edu.pl', role: 'student' } },
      };
    });
    const service = createAuthHttp(client, {
      loadCurrentSession: async () => ({
        token: 'tok-1',
        user: {
          id: 'u-1',
          role: 'student',
          name: 'Jan Kowalski',
          email: 'jan.k@student.pk.edu.pl',
          field: null,
          groups: null,
        },
      }),
      loadProfile: () => {
        loadCalls += 1;
        if (loadCalls === 1) {
          notifyLoadStarted();
          return new Promise((resolve) => {
            resolveLoad = resolve;
          });
        }
        return Promise.resolve(null);
      },
      saveProfile: async () => {},
    });

    const mePromise = service.getCurrentUser('tok-1');
    await loadStarted;
    await service.saveGroupChoice('u-1', { ...INITIAL_CHOICE, lab: 'L4' });
    resolveLoad({ name: 'Stare Imię', field: INITIAL_CHOICE.field, groups: INITIAL_CHOICE });

    const meResult = await mePromise;
    expect(meResult.ok).toBe(true);
    if (meResult.ok) {
      expect(meResult.user.name).toBe('Jan Kowalski');
      expect(meResult.user.groups?.lab).toBe('L4');
    }

    const signedIn = await service.signIn('jan.k@student.pk.edu.pl', 'strong-password-10');
    expect(signedIn.ok).toBe(true);
    if (signedIn.ok) {
      expect(signedIn.session.user.name).toBe('Jan Kowalski');
      expect(signedIn.session.user.groups?.lab).toBe('L4');
    }
  });

  test('verifyEmail snapshots pending verification before the HTTP request completes', async () => {
    const pendingStore = createPendingVerificationStore();
    pendingStore.set('jan.k@student.pk.edu.pl', {
      password: 'first-password-10',
      name: 'Pierwsze Imię',
      field: INITIAL_CHOICE.field,
    });

    let resolveRequest!: (value: HttpResult<unknown>) => void;
    const { client } = createStubHttpClient(
      () =>
        new Promise((resolve) => {
          resolveRequest = resolve;
        }),
    );
    const service = createAuthHttp(client, {
      getPendingVerification: (email) => pendingStore.get(email),
      loadProfile: async () => null,
      saveProfile: async () => {},
    });

    const pendingPromise = service.verifyEmail({
      email: 'jan.k@student.pk.edu.pl',
      code: '123456',
      password: 'first-password-10',
    });

    pendingStore.set('jan.k@student.pk.edu.pl', {
      password: 'replacement-password-10',
      name: 'Nowe Imię',
      field: null,
    });

    resolveRequest({
      ok: true,
      status: 200,
      data: { token: 'tok-1', user: { id: 'u-1', email: 'jan.k@student.pk.edu.pl', role: 'student' } },
    });

    const verified = await pendingPromise;
    expect(verified).toEqual({
      ok: true,
      session: {
        token: 'tok-1',
        user: {
          id: 'u-1',
          role: 'student',
          name: 'Pierwsze Imię',
          email: 'jan.k@student.pk.edu.pl',
          field: INITIAL_CHOICE.field,
          groups: null,
        },
      },
    });
  });

  test('signOut maps empty token, 204, 401 unauthorized, and transport/server errors', async () => {
    const { client, calls } = createStubHttpClient(async () => ({
      ok: true,
      status: 204,
      data: undefined,
    }));
    const service = createAuthHttp(client);

    await expect(service.signOut('   ')).resolves.toEqual({ ok: false, error: 'unauthorized' });
    expect(calls).toHaveLength(0);

    await expect(service.signOut('tok-signout')).resolves.toEqual({ ok: true });
    expect(calls).toEqual([{ method: 'POST', path: '/auth/sign-out', body: undefined, token: 'tok-signout' }]);

    const errorCases: [HttpResult<unknown>, unknown][] = [
      [{ ok: false, kind: 'api-error', status: 401, error: 'unauthorized' }, { ok: false, error: 'unauthorized' }],
      [{ ok: false, kind: 'api-error', status: 403, error: 'forbidden' }, { ok: false, error: 'server-error' }],
      [{ ok: false, kind: 'timeout', message: 'timed out' }, { ok: false, error: 'network-error' }],
      [{ ok: false, kind: 'server-error', status: 500 }, { ok: false, error: 'server-error' }],
    ];

    for (const [httpResult, expected] of errorCases) {
      const { client: errClient } = createStubHttpClient(async () => httpResult);
      await expect(createAuthHttp(errClient).signOut('tok-signout')).resolves.toEqual(expected);
    }
  });

  test('tolerates profile storage failures during signIn, verifyEmail, and saveGroupChoice', async () => {
    const pendingStore = createPendingVerificationStore();
    pendingStore.set('jan.k@student.pk.edu.pl', {
      password: 'strong-password-10',
      name: 'Jan Kowalski',
      field: INITIAL_CHOICE.field,
    });
    const { client } = createStubHttpClient(async () => ({
      ok: true,
      status: 200,
      data: { token: 'tok-1', user: { id: 'u-1', email: 'jan.k@student.pk.edu.pl', role: 'student' } },
    }));
    const service = createAuthHttp(client, {
      getPendingVerification: (email) => pendingStore.get(email),
      loadProfile: async () => {
        throw new Error('storage read failed');
      },
      saveProfile: async () => {
        throw new Error('storage write failed');
      },
    });

    const verified = await service.verifyEmail({
      email: 'jan.k@student.pk.edu.pl',
      code: '123456',
      password: 'strong-password-10',
    });
    expect(verified.ok).toBe(true);
    const updated = await service.saveGroupChoice('u-1', INITIAL_CHOICE);
    expect(updated.groups).toEqual(INITIAL_CHOICE);
    const signedIn = await service.signIn('jan.k@student.pk.edu.pl', 'strong-password-10');
    expect(signedIn).toEqual({
      ok: true,
      session: {
        token: 'tok-1',
        user: {
          id: 'u-1',
          role: 'student',
          name: 'Jan Kowalski',
          email: 'jan.k@student.pk.edu.pl',
          field: INITIAL_CHOICE.field,
          groups: INITIAL_CHOICE,
        },
      },
    });
  });

  test('works end-to-end with real createHttpClient without Content-Type on sign-out and never throws on fetch failures', async () => {
    const fetchCalls: { url: string; method?: string; headers?: Record<string, string>; body?: unknown }[] = [];
    const fetchFn: HttpFetch = jest.fn<HttpFetch>(async (url: string, init?: RequestInit) => {
      fetchCalls.push({
        url,
        method: init?.method,
        headers: init?.headers as Record<string, string> | undefined,
        body: init?.body,
      });
      if (url.endsWith('/auth/sign-out')) {
        return makeResponse({ status: 204 });
      }
      if (url.endsWith('/auth/sign-in')) {
        throw new TypeError('Failed to fetch');
      }
      return makeResponse({ status: 500, body: '{broken-json' });
    });

    const httpClient = createHttpClient({ baseUrl: 'http://127.0.0.1:3000', fetchFn });
    const service = createAuthHttp(httpClient, {
      loadProfile: async () => null,
      saveProfile: async () => {},
    });

    const signOutResult = await service.signOut('bearer-secret-token');
    expect(signOutResult).toEqual({ ok: true });
    expect(fetchCalls[0]).toEqual({
      url: 'http://127.0.0.1:3000/auth/sign-out',
      method: 'POST',
      headers: { Authorization: 'Bearer bearer-secret-token' },
      body: undefined,
    });
    expect(fetchCalls[0]?.headers?.['Content-Type']).toBeUndefined();

    await expect(service.signIn('jan@student.pk.edu.pl', 'strong-password-10')).resolves.toEqual({
      ok: false,
      error: 'network-error',
    });
    await expect(service.getCurrentUser('bearer-secret-token')).resolves.toEqual({
      ok: false,
      error: 'server-error',
    });

    const throwingClient: HttpClient = {
      baseUrl: 'http://127.0.0.1:3000',
      async request() {
        throw new Error('boom');
      },
      async get() {
        throw new Error('boom');
      },
      async post() {
        throw new Error('boom');
      },
      async put() {
        throw new Error('boom');
      },
      async patch() {
        throw new Error('boom');
      },
      async delete() {
        throw new Error('boom');
      },
    };
    await expect(createAuthHttp(throwingClient).signOut('tok')).resolves.toEqual({
      ok: false,
      error: 'network-error',
    });
  });
});
