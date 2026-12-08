import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { AccountsRepo } from '../src/accounts/accounts-repo.ts';
import { buildApp } from '../src/app.ts';
import { matchesIfNoneMatch, type MyPlanResult, type PlansRepo } from '../src/plans/plan-repo.ts';
import { createMemoryMailer } from './support/memory-mailer.ts';
import { createMemorySessionStore } from './support/memory-session-store.ts';
import { stubAccountDeps } from './support/app-stubs.ts';

type Ctx = { after: (fn: () => Promise<void>) => void };

function buildWithPlans(t: Ctx, plans: PlansRepo) {
  const sessionStore = createMemorySessionStore();
  const accounts: AccountsRepo = {
    findByEmail: async () => undefined,
    findByPkEmail: async () => undefined,
    findDomainRole: async () => undefined,
    findPrincipalById: async (id) => ({
      id,
      email: 'jan.kowalski@student.pk.edu.pl',
      baseRole: 'student',
      assignmentRoles: [],
      verifiedAt: new Date(),
    }),
    registerPending: async () => {
      throw new Error('not used');
    },
    inTransaction: async () => {
      throw new Error('not used');
    },
    verifyPendingEmail: async () => {
      throw new Error('not used');
    },
    resetPassword: async () => {
      throw new Error('not used');
    },
  };

  const app = buildApp({
    mailer: createMemoryMailer(),
    db: { query: async () => ({}) },
    sessionStore,
    accounts,
    plans,
    verification: stubAccountDeps().verification,
  });
  t.after(() => app.close());

  return { app, sessionStore };
}

function makeFakePlansRepo(overrides?: Partial<PlansRepo>): PlansRepo {
  const currentEtag = '"sha256:week-a-etag-123"';
  return {
    async getPlanVersion() {
      return {
        status: 'ok',
        cohortId: '11111111-1111-4111-8111-111111111101',
        planVersion: 4,
        planHash: 'sha256:cohort-hash-v4',
        updatedAt: '2026-12-07T09:30:00.000Z',
      };
    },
    async getMyPlan(_userId, _range, options): Promise<MyPlanResult> {
      if (matchesIfNoneMatch(options?.ifNoneMatch, currentEtag)) {
        return {
          status: 'not-modified',
          planVersion: 4,
          planHash: 'sha256:cohort-hash-v4',
          etag: currentEtag,
        };
      }
      return {
        status: 'ok',
        etag: currentEtag,
        planVersion: 4,
        planHash: 'sha256:cohort-hash-v4',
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
          languageGroup: null,
        },
        semester: {
          startDate: '2026-10-01',
          endDate: '2027-01-31',
          weekAStart: '2026-11-09',
          daysOff: [],
        },
        occurrences: [],
        personalization: {
          addedSeriesIds: [],
          hiddenSeriesIds: [],
        },
      };
    },
    ...overrides,
  };
}

test('GET /plans/my and GET /plans/version return 401 without a token', async (t) => {
  const { app } = buildWithPlans(t, makeFakePlansRepo());

  const ver = await app.inject({ method: 'GET', url: '/plans/version' });
  assert.equal(ver.statusCode, 401);

  const my = await app.inject({ method: 'GET', url: '/plans/my' });
  assert.equal(my.statusCode, 401);
});

test('GET /plans/my and GET /plans/version return 409 groups-not-chosen when repo reports no-groups', async (t) => {
  const { app, sessionStore } = buildWithPlans(
    t,
    makeFakePlansRepo({
      getPlanVersion: async () => ({ status: 'no-groups' }),
      getMyPlan: async () => ({ status: 'no-groups' }),
    }),
  );
  const token = (await sessionStore.issue('11111111-1111-1111-8111-111111111111', { passwordHash: 'h' }))!;

  const ver = await app.inject({
    method: 'GET',
    url: '/plans/version',
    headers: { authorization: `Bearer ${token}` },
  });
  assert.equal(ver.statusCode, 409);
  assert.deepEqual(ver.json(), { error: 'groups-not-chosen' });

  const my = await app.inject({
    method: 'GET',
    url: '/plans/my',
    headers: { authorization: `Bearer ${token}` },
  });
  assert.equal(my.statusCode, 409);
  assert.deepEqual(my.json(), { error: 'groups-not-chosen' });
});

test('GET /plans/my validates weekStart as Monday and rejects mixed or invalid from/to ranges', async (t) => {
  const receivedRanges: Array<{ from: string; to: string } | undefined> = [];
  const { app, sessionStore } = buildWithPlans(
    t,
    makeFakePlansRepo({
      getMyPlan: async (userId, range, options) => {
        receivedRanges.push(range);
        return makeFakePlansRepo().getMyPlan(userId, range, options);
      },
    }),
  );
  const token = (await sessionStore.issue('11111111-1111-1111-8111-111111111111', { passwordHash: 'h' }))!;

  const nonMonday = await app.inject({
    method: 'GET',
    url: '/plans/my?weekStart=2026-11-10',
    headers: { authorization: `Bearer ${token}` },
  });
  assert.equal(nonMonday.statusCode, 400);
  assert.deepEqual(nonMonday.json(), { error: 'invalid-input' });

  const mixed = await app.inject({
    method: 'GET',
    url: '/plans/my?weekStart=2026-11-09&from=2026-11-09&to=2026-11-15',
    headers: { authorization: `Bearer ${token}` },
  });
  assert.equal(mixed.statusCode, 400);

  const missingTo = await app.inject({
    method: 'GET',
    url: '/plans/my?from=2026-11-09',
    headers: { authorization: `Bearer ${token}` },
  });
  assert.equal(missingTo.statusCode, 400);

  const inverted = await app.inject({
    method: 'GET',
    url: '/plans/my?from=2026-11-16&to=2026-11-09',
    headers: { authorization: `Bearer ${token}` },
  });
  assert.equal(inverted.statusCode, 400);

  const validFromTo = await app.inject({
    method: 'GET',
    url: '/plans/my?from=2026-11-09&to=2026-11-15',
    headers: { authorization: `Bearer ${token}` },
  });
  assert.equal(validFromTo.statusCode, 200);
  assert.deepEqual(receivedRanges, [{ from: '2026-11-09', to: '2026-11-15' }]);
});

test('GET /plans/my handles quoted ETag, weak W/ ETag, comma-separated lists, and wildcard in If-None-Match', async (t) => {
  const { app, sessionStore } = buildWithPlans(t, makeFakePlansRepo());
  const token = (await sessionStore.issue('11111111-1111-1111-8111-111111111111', { passwordHash: 'h' }))!;

  const initial = await app.inject({
    method: 'GET',
    url: '/plans/my?weekStart=2026-11-09',
    headers: { authorization: `Bearer ${token}` },
  });
  assert.equal(initial.statusCode, 200);
  assert.equal(initial.headers.etag, '"sha256:week-a-etag-123"');

  for (const headerValue of [
    '"sha256:week-a-etag-123"',
    'sha256:week-a-etag-123',
    'W/"sha256:week-a-etag-123"',
    '"sha256:other", "sha256:week-a-etag-123"',
    '*',
  ]) {
    const res = await app.inject({
      method: 'GET',
      url: '/plans/my?weekStart=2026-11-09',
      headers: {
        authorization: `Bearer ${token}`,
        'if-none-match': headerValue,
      },
    });
    assert.equal(res.statusCode, 304, headerValue);
    assert.equal(res.headers.etag, '"sha256:week-a-etag-123"');
    assert.equal(res.headers['x-plan-version'], '4');
    assert.equal(res.headers['x-plan-hash'], 'sha256:cohort-hash-v4');
  }
});
