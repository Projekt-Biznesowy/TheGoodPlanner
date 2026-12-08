import { afterEach, describe, expect, jest, test } from '@jest/globals';

import type { HttpFetch } from '@/services/http-client';

declare function require(id: '@/services/auth'): typeof import('@/services/auth');
declare function require(id: '@/services/auth-mock'): typeof import('@/services/auth-mock');
declare function require(id: '@/services/auth-http'): typeof import('@/services/auth-http');

function loadAuthModules() {
  jest.resetModules();
  const auth = require('@/services/auth');
  const authMock = require('@/services/auth-mock');
  const authHttp = require('@/services/auth-http');
  return { auth, authMock, authHttp };
}

describe('auth service entry point', () => {
  const originalApiUrl = process.env.EXPO_PUBLIC_API_URL;
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    if (originalApiUrl === undefined) {
      delete process.env.EXPO_PUBLIC_API_URL;
    } else {
      process.env.EXPO_PUBLIC_API_URL = originalApiUrl;
    }
    globalThis.fetch = originalFetch;
    jest.resetModules();
  });

  test('selects mockAuthService and enables demo sign-in when EXPO_PUBLIC_API_URL is unset', async () => {
    delete process.env.EXPO_PUBLIC_API_URL;
    const { auth, authMock } = loadAuthModules();

    expect(auth.authService).toBe(authMock.authService);
    expect(auth.isMockAuth()).toBe(true);
    expect(auth.isDemoSignInAvailable()).toBe(true);
    expect(typeof auth.authService.signInDemo).toBe('function');

    const demoSession = await auth.authService.signInDemo!('student');
    expect(demoSession.user.role).toBe('student');
  });

  test('falls back to mockAuthService when EXPO_PUBLIC_API_URL is empty or whitespace only', () => {
    for (const blankUrl of ['', '   ', '\t\n']) {
      process.env.EXPO_PUBLIC_API_URL = blankUrl;
      const { auth, authMock } = loadAuthModules();

      expect(auth.authService).toBe(authMock.authService);
      expect(auth.isMockAuth()).toBe(true);
      expect(auth.isDemoSignInAvailable()).toBe(true);
    }
  });

  test('selects httpAuthService, hides demo sign-in, and calls configured backend when EXPO_PUBLIC_API_URL is set', async () => {
    process.env.EXPO_PUBLIC_API_URL = 'http://127.0.0.1:3000';
    const { auth, authHttp } = loadAuthModules();

    expect(auth.authService).toBe(authHttp.authService);
    expect(auth.isMockAuth()).toBe(false);
    expect(auth.isDemoSignInAvailable()).toBe(false);
    expect('signInDemo' in auth.authService).toBe(false);
    expect(auth.authService.signInDemo).toBeUndefined();

    const fetchMock = jest.fn<HttpFetch>(async () => {
      return {
        status: 200,
        ok: true,
        headers: { get: () => null } as unknown as Headers,
        text: async () => JSON.stringify({ id: 'u-1', email: 'jan.kowalski@student.pk.edu.pl', role: 'student' }),
      } as unknown as Response;
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const currentUser = await auth.authService.getCurrentUser('tok-live-1');
    expect(fetchMock).toHaveBeenCalledWith(
      'http://127.0.0.1:3000/auth/me',
      expect.objectContaining({
        method: 'GET',
        headers: { Authorization: 'Bearer tok-live-1' },
      }),
    );
    expect(currentUser).toEqual({
      ok: true,
      profileSource: 'minimal',
      user: {
        id: 'u-1',
        role: 'student',
        name: 'Jan Kowalski',
        email: 'jan.kowalski@student.pk.edu.pl',
        field: null,
        groups: null,
      },
    });
  });

  test('selects httpAuthService when EXPO_PUBLIC_API_URL has surrounding spaces or trailing slash', async () => {
    process.env.EXPO_PUBLIC_API_URL = '  https://api.example.pk.edu.pl/v1/  ';
    const { auth, authHttp } = loadAuthModules();

    expect(auth.authService).toBe(authHttp.authService);
    expect(auth.isMockAuth()).toBe(false);
    expect(auth.isDemoSignInAvailable()).toBe(false);

    const fetchMock = jest.fn<HttpFetch>(async () => {
      return {
        status: 204,
        ok: true,
        headers: { get: () => null } as unknown as Headers,
        text: async () => '',
      } as unknown as Response;
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    await expect(auth.authService.signOut('tok-1')).resolves.toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledWith(
      'https://api.example.pk.edu.pl/v1/auth/sign-out',
      expect.objectContaining({
        method: 'POST',
        headers: { Authorization: 'Bearer tok-1' },
      }),
    );
  });

  test('selects httpAuthService without falling back to mock when EXPO_PUBLIC_API_URL is non-blank but invalid', async () => {
    process.env.EXPO_PUBLIC_API_URL = 'not-a-valid-url';
    const { auth, authHttp } = loadAuthModules();

    expect(auth.authService).toBe(authHttp.authService);
    expect(auth.isMockAuth()).toBe(false);
    expect(auth.isDemoSignInAvailable()).toBe(false);
    await expect(auth.authService.signIn('jan@student.pk.edu.pl', 'strong-password-10')).resolves.toEqual({
      ok: false,
      error: 'network-error',
    });
  });

  test('isDemoSignInAvailable requires both mock mode and signInDemo on the service', () => {
    delete process.env.EXPO_PUBLIC_API_URL;
    const { auth, authMock, authHttp } = loadAuthModules();

    expect(auth.isDemoSignInAvailable(authMock.authService, undefined)).toBe(true);
    expect(auth.isDemoSignInAvailable(authMock.authService, 'http://127.0.0.1:3000')).toBe(false);
    expect(auth.isDemoSignInAvailable(authHttp.authService, undefined)).toBe(false);
    expect(auth.isDemoSignInAvailable(authHttp.authService, 'http://127.0.0.1:3000')).toBe(false);
  });
});
