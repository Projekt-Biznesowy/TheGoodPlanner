import { describe, expect, jest, test } from '@jest/globals';

import { createHttpClient, type HttpClient, type HttpClientOptions, type HttpFetch, type HttpResult } from '@/services/http-client';
import { createPlanHttp } from '@/services/plan-http';
import type { LecturerPlanResponse, MyPlanResponse, PlanVersionResponse } from '@/services/plan-types';

const makeMyPlanPayload = (overrides: Partial<MyPlanResponse> = {}): MyPlanResponse => ({
  planVersion: 4,
  planHash: 'sha256:8c3d1e9a7b2f4012',
  savedAt: '2026-12-07T09:30:05.000Z',
  cohort: {
    id: '11111111-1111-4111-8111-111111111101',
    facultyCode: 'WIiM',
    fieldName: 'Informatyka',
    degree: 'FIRST',
    studyMode: 'FULL_TIME',
    academicYear: '2026/2027',
    semester: 3,
    specialization: null,
  },
  groups: {
    deanGroup: 'GL1',
    labGroup: 'L3',
    exerciseGroup: 'C2',
    languageGroup: 'ANG-B2',
  },
  semester: {
    startDate: '2026-10-01',
    endDate: '2027-01-31',
    weekAStart: '2026-11-09',
    daysOff: [{ date: '2026-11-11', label: 'Święto Niepodległości' }],
  },
  occurrences: [
    {
      id: '33333333-3333-4333-8333-333333333301',
      seriesId: '44444444-4444-4444-8444-444444444401',
      date: '2026-11-09',
      weekday: 1,
      startTime: '08:30',
      endTime: '10:00',
      kind: 'LECTURE',
      subjectName: 'Systemy operacyjne',
      subjectCode: 'SO',
      roomCode: 'A-1',
      lecturerName: 'dr hab. Marek Wójcik',
      deliveryMode: 'IN_PERSON',
      recurrence: 'WEEKLY',
      status: 'SCHEDULED',
      teamsLink: null,
      groupLabel: 'GL1–GL3',
      changeNotice: null,
    },
  ],
  personalization: {
    addedSeriesIds: [],
    hiddenSeriesIds: [],
  },
  ...overrides,
});

const makeLecturerPlanPayload = (overrides: Partial<LecturerPlanResponse> = {}): LecturerPlanResponse => ({
  lecturerId: '55555555-5555-4555-8555-555555555501',
  displayName: 'dr Anna Nowak',
  planVersion: 4,
  planHash: 'sha256:8c3d1e9a7b2f4012',
  updatedAt: '2026-12-07T09:30:00.000Z',
  occurrences: [
    {
      id: '33333333-3333-4333-8333-333333333302',
      seriesId: '44444444-4444-4444-8444-444444444402',
      date: '2026-11-09',
      weekday: 1,
      startTime: '12:00',
      endTime: '13:30',
      kind: 'LECTURE',
      subjectName: 'Hurtownie danych',
      subjectCode: 'HD',
      roomCode: 'Zdalnie',
      lecturerName: 'dr Anna Nowak',
      deliveryMode: 'ONLINE',
      recurrence: 'WEEKLY',
      status: 'CHANGED',
      teamsLink: 'https://teams.microsoft.com/l/meetup-join/example',
      groupLabel: 'GL1–GL3',
      changeNotice: {
        id: '77777777-7777-4777-8777-777777777701',
        kind: 'ROOM_CHANGE',
        scope: 'OCCURRENCE',
        comment: 'Przeniesione na Teams',
      },
    },
  ],
  ...overrides,
});

function createStubClient(
  handler: (path: string, options?: Parameters<HttpClient['get']>[1]) => Promise<HttpResult<unknown>>,
): {
  client: HttpClient;
  calls: { path: string; options?: Parameters<HttpClient['get']>[1] }[];
} {
  const calls: { path: string; options?: Parameters<HttpClient['get']>[1] }[] = [];
  const client: HttpClient = {
    baseUrl: 'http://127.0.0.1:3000',
    async request() {
      throw new Error('Unexpected request()');
    },
    async get<T = unknown>(
      path: string,
      options?: Parameters<HttpClient['get']>[1],
    ): Promise<HttpResult<T>> {
      calls.push({ path, options });
      return (await handler(path, options)) as HttpResult<T>;
    },
    async post() {
      throw new Error('Unexpected POST');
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

describe('createPlanHttp', () => {
  test('calls GET /plans/version and maps 200 and domain/transport failures', async () => {
    const versionPayload: PlanVersionResponse = {
      cohortId: '11111111-1111-4111-8111-111111111101',
      planVersion: 4,
      planHash: 'sha256:8c3d1e9a7b2f4012',
      updatedAt: '2026-12-07T09:30:00.000Z',
    };
    const { client, calls } = createStubClient(async () => ({
      ok: true,
      status: 200,
      data: versionPayload,
      planVersion: 0,
      planHash: 'sha256:header',
    }));
    const service = createPlanHttp(client);

    const res = await service.getPlanVersion('tok-1');
    expect(calls[0]).toEqual({ path: '/plans/version', options: { token: 'tok-1', signal: undefined } });
    expect(res).toEqual({
      ok: true,
      data: versionPayload,
      planVersion: 0,
      planHash: 'sha256:header',
    });

    const groupsNotChosen = createPlanHttp(
      createStubClient(async () => ({
        ok: false,
        kind: 'api-error',
        status: 409,
        error: 'groups-not-chosen',
      })).client,
    );
    expect(await groupsNotChosen.getPlanVersion('tok-1')).toEqual({ ok: false, error: 'groups-not-chosen' });
  });

  test('calls GET /plans/my with optional weekStart and If-None-Match and handles 200 and 304', async () => {
    const payload = makeMyPlanPayload();
    const { client, calls } = createStubClient(async (_path, options) => {
      if (options?.headers?.['If-None-Match'] === 'sha256:8c3d1e9a7b2f4012') {
        return {
          ok: true,
          status: 304,
          data: undefined,
          etag: '"sha256:8c3d1e9a7b2f4012"',
          planVersion: 4,
          planHash: 'sha256:8c3d1e9a7b2f4012',
        };
      }
      return {
        ok: true,
        status: 200,
        data: payload,
        etag: '"sha256:8c3d1e9a7b2f4012"',
        planVersion: 4,
        planHash: 'sha256:8c3d1e9a7b2f4012',
      };
    });
    const service = createPlanHttp(client);

    const fresh = await service.getMyPlan('tok-1', { weekStart: ' 2026-11-09 ' });
    expect(calls[0].path).toBe('/plans/my?weekStart=2026-11-09');
    expect(calls[0].options?.headers).toBeUndefined();
    expect(fresh).toEqual({
      ok: true,
      status: 'ok',
      data: payload,
      etag: '"sha256:8c3d1e9a7b2f4012"',
      planVersion: 4,
      planHash: 'sha256:8c3d1e9a7b2f4012',
    });

    const cached = await service.getMyPlan('tok-1', {
      weekStart: '   ',
      ifNoneMatch: ' sha256:8c3d1e9a7b2f4012 ',
    });
    expect(calls[1].path).toBe('/plans/my');
    expect(calls[1].options?.headers).toEqual({ 'If-None-Match': 'sha256:8c3d1e9a7b2f4012' });
    expect(cached).toEqual({
      ok: true,
      status: 'not-modified',
      etag: '"sha256:8c3d1e9a7b2f4012"',
      planVersion: 4,
      planHash: 'sha256:8c3d1e9a7b2f4012',
    });
  });

  test('maps 401, 403, 409, 503, 500, timeout, and network errors on GET /plans/my', async () => {
    const cases: [HttpResult<unknown>, string][] = [
      [{ ok: false, kind: 'api-error', status: 401, error: 'unauthorized' }, 'unauthorized'],
      [{ ok: false, kind: 'api-error', status: 403, error: 'forbidden' }, 'forbidden'],
      [{ ok: false, kind: 'api-error', status: 409, error: 'groups-not-chosen' }, 'groups-not-chosen'],
      [{ ok: false, kind: 'api-error', status: 400, error: 'invalid-input' }, 'invalid-input'],
      [{ ok: false, kind: 'server-error', status: 503, error: 'unavailable' }, 'unavailable'],
      [{ ok: false, kind: 'server-error', status: 503 }, 'unavailable'],
      [{ ok: false, kind: 'server-error', status: 500, error: 'internal' }, 'server-error'],
      [{ ok: false, kind: 'invalid-response', status: 200, message: 'bad json' }, 'server-error'],
      [{ ok: false, kind: 'timeout', message: 'Request timed out' }, 'network-error'],
      [{ ok: false, kind: 'network-error', message: 'offline' }, 'network-error'],
    ];

    for (const [httpResult, expectedError] of cases) {
      const service = createPlanHttp(createStubClient(async () => httpResult).client);
      expect(await service.getMyPlan('tok-1')).toEqual({ ok: false, error: expectedError });
    }
  });

  test('calls GET /plans/lecturer and maps 200 and 404 lecturer-not-linked', async () => {
    const payload = makeLecturerPlanPayload();
    const { client, calls } = createStubClient(async () => ({
      ok: true,
      status: 200,
      data: payload,
    }));
    const service = createPlanHttp(client);

    const okRes = await service.getLecturerPlan('tok-lect', { weekStart: '2026-11-09' });
    expect(calls[0].path).toBe('/plans/lecturer?weekStart=2026-11-09');
    expect(okRes).toEqual({
      ok: true,
      data: payload,
      planVersion: 4,
      planHash: 'sha256:8c3d1e9a7b2f4012',
    });

    const notLinked = createPlanHttp(
      createStubClient(async () => ({
        ok: false,
        kind: 'api-error',
        status: 404,
        error: 'lecturer-not-linked',
      })).client,
    );
    expect(await notLinked.getLecturerPlan('tok-lect')).toEqual({
      ok: false,
      error: 'lecturer-not-linked',
    });
  });

  test('rejects blank tokens without calling the client and catches malformed payloads or client throws', async () => {
    const { client: neverCalled, calls } = createStubClient(async () => {
      throw new Error('Should not be called');
    });
    const service = createPlanHttp(neverCalled);
    expect(await service.getPlanVersion('  ')).toEqual({ ok: false, error: 'unauthorized' });
    expect(await service.getMyPlan('')).toEqual({ ok: false, error: 'unauthorized' });
    expect(await service.getLecturerPlan('\t')).toEqual({ ok: false, error: 'unauthorized' });
    expect(calls).toHaveLength(0);

    const malformedMyPlan = createPlanHttp(
      createStubClient(async () => ({
        ok: true,
        status: 200,
        data: { ...makeMyPlanPayload(), occurrences: [{ id: 'broken' }] },
      })).client,
    );
    expect(await malformedMyPlan.getMyPlan('tok-1')).toEqual({ ok: false, error: 'server-error' });

    const unexpected304OnVersion = createPlanHttp(
      createStubClient(async () => ({
        ok: true,
        status: 304,
        data: undefined,
      })).client,
    );
    expect(await unexpected304OnVersion.getPlanVersion('tok-1')).toEqual({ ok: false, error: 'server-error' });

    const throwingClient = createPlanHttp(
      createStubClient(async () => {
        throw new Error('boom');
      }).client,
    );
    expect(await throwingClient.getMyPlan('tok-1')).toEqual({ ok: false, error: 'network-error' });
  });

  test('works end-to-end with createHttpClient across 200, 304, and 401 onUnauthorized', async () => {
    const payload = makeMyPlanPayload();
    const onUnauthorized = jest.fn<NonNullable<HttpClientOptions['onUnauthorized']>>();
    const fetchFn = jest
      .fn<HttpFetch>()
      .mockResolvedValueOnce(
        makeResponse({
          status: 200,
          body: JSON.stringify(payload),
          headers: {
            ETag: '"sha256:8c3d1e9a7b2f4012"',
            'X-Plan-Version': '4',
            'X-Plan-Hash': 'sha256:8c3d1e9a7b2f4012',
          },
        }),
      )
      .mockResolvedValueOnce(
        makeResponse({
          status: 304,
          body: '',
          headers: {
            ETag: '"sha256:8c3d1e9a7b2f4012"',
            'X-Plan-Version': '4',
            'X-Plan-Hash': 'sha256:8c3d1e9a7b2f4012',
          },
        }),
      )
      .mockResolvedValueOnce(
        makeResponse({
          status: 401,
          body: JSON.stringify({ error: 'unauthorized' }),
        }),
      );

    const client = createHttpClient({
      baseUrl: 'http://127.0.0.1:3000',
      fetchFn,
      onUnauthorized,
    });
    const service = createPlanHttp(client);

    const first = await service.getMyPlan('tok-live');
    expect(first.ok && first.status).toBe('ok');

    const second = await service.getMyPlan('tok-live', { ifNoneMatch: 'sha256:8c3d1e9a7b2f4012' });
    expect(second).toEqual({
      ok: true,
      status: 'not-modified',
      etag: '"sha256:8c3d1e9a7b2f4012"',
      planVersion: 4,
      planHash: 'sha256:8c3d1e9a7b2f4012',
    });

    const third = await service.getMyPlan('expired-tok');
    expect(third).toEqual({ ok: false, error: 'unauthorized' });
    expect(onUnauthorized).toHaveBeenCalledWith({ path: '/plans/my', error: 'unauthorized' });
  });
});
