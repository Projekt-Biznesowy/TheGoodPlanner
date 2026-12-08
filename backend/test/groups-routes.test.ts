import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { AccountsRepo, PrincipalRecord } from '../src/accounts/accounts-repo.ts';
import { buildApp } from '../src/app.ts';
import type { GroupsRepo, ListGroupsQuery, SaveMyGroupsInput } from '../src/groups/groups-repo.ts';
import { stubAccountDeps } from './support/app-stubs.ts';
import { createMemorySessionStore } from './support/memory-session-store.ts';

const COHORT_ID = 'aaaaaaaa-1111-4111-8111-111111111101';
const DEAN_GROUP_ID = 'bbbbbbbb-6666-4666-8666-666666666601';
const LAB_GROUP_ID = '66666666-6666-4666-8666-666666666603';
const EXERCISE_GROUP_ID = '66666666-6666-4666-8666-666666666604';
const LANGUAGE_GROUP_ID = '66666666-6666-4666-8666-666666666605';
const MISSING_ID = '99999999-9999-4999-8999-999999999999';

function buildTestHarness(
  t: { after: (fn: () => Promise<void> | void) => void },
  overrides: Partial<GroupsRepo> = {},
) {
  const sessionStore = createMemorySessionStore();
  const principals = new Map<string, PrincipalRecord>([
    [
      'user-student',
      { id: 'user-student', email: 's@student.pk.edu.pl', baseRole: 'student', verifiedAt: new Date(), assignmentRoles: [] },
    ],
    [
      'user-starosta',
      { id: 'user-starosta', email: 'st@student.pk.edu.pl', baseRole: 'student', verifiedAt: new Date(), assignmentRoles: ['starosta'] },
    ],
    [
      'user-lecturer',
      { id: 'user-lecturer', email: 'l@pk.edu.pl', baseRole: 'lecturer', verifiedAt: new Date(), assignmentRoles: [] },
    ],
    [
      'user-admin',
      { id: 'user-admin', email: 'admin@pk.edu.pl', baseRole: 'lecturer', verifiedAt: new Date(), assignmentRoles: ['admin'] },
    ],
    [
      'user-unverified',
      { id: 'user-unverified', email: 'pending@student.pk.edu.pl', baseRole: 'student', verifiedAt: null, assignmentRoles: [] },
    ],
  ]);

  const accounts: AccountsRepo = {
    findByEmail: async () => undefined,
    findByPkEmail: async () => undefined,
    findDomainRole: async () => undefined,
    findPrincipalById: async (id) => principals.get(id),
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

  const listCalls: ListGroupsQuery[] = [];
  const saveCalls: SaveMyGroupsInput[] = [];

  const groups: GroupsRepo = {
    listGroups: async (query) => {
      listCalls.push(query);
      if (overrides.listGroups) {
        return overrides.listGroups(query);
      }
      if (query.cohortId === MISSING_ID) {
        return { ok: false, error: 'not-found' };
      }
      if (!query.cohortId && query.callerUserId !== 'user-student') {
        return { ok: false, error: 'invalid-input' };
      }
      return {
        ok: true,
        cohortId: query.cohortId ?? COHORT_ID,
        groups: [
          {
            id: DEAN_GROUP_ID,
            code: 'GL1',
            kind: 'DEAN',
            name: 'Grupa dziekańska GL1',
            parentGroupId: null,
            parentCode: null,
            size: 32,
            capacity: null,
            full: false,
          },
          {
            id: LAB_GROUP_ID,
            code: 'L3',
            kind: 'LAB',
            name: 'Laboratorium L3',
            parentGroupId: DEAN_GROUP_ID,
            parentCode: 'GL1',
            size: 16,
            capacity: null,
            full: false,
          },
        ],
      };
    },
    saveMyGroups: async (input) => {
      saveCalls.push(input);
      if (overrides.saveMyGroups) {
        return overrides.saveMyGroups(input);
      }
      return {
        ok: true,
        choice: {
          deanGroup: 'GL1',
          labGroup: input.labGroupId ? 'L3' : null,
          exerciseGroup: input.exerciseGroupId ? 'C2' : null,
          languageGroup: input.languageGroupId ? 'J1' : null,
        },
        planVersion: 4,
        planHash: 'sha256:testplanhash',
      };
    },
  };

  const { mailer, verification } = stubAccountDeps();
  const app = buildApp({
    db: { query: async () => ({ rows: [] }) },
    sessionStore,
    accounts,
    mailer,
    verification,
    groups,
  });
  t.after(() => app.close());

  return { app, sessionStore, listCalls, saveCalls };
}

test('GET /groups enforces authentication, allows all signed-in roles, and sets security headers', async (t) => {
  const { app, sessionStore, listCalls } = buildTestHarness(t);
  const studentToken = await sessionStore.issue('user-student', { passwordHash: 'h' });
  const starostaToken = await sessionStore.issue('user-starosta', { passwordHash: 'h' });
  const lecturerToken = await sessionStore.issue('user-lecturer', { passwordHash: 'h' });
  const adminToken = await sessionStore.issue('user-admin', { passwordHash: 'h' });
  const unverifiedToken = await sessionStore.issue('user-unverified', { passwordHash: 'h' });

  const noAuth = await app.inject({
    method: 'GET',
    url: `/groups?cohortId=${COHORT_ID}`,
  });
  assert.equal(noAuth.statusCode, 401);
  assert.deepEqual(noAuth.json(), { error: 'unauthorized' });

  const unverifiedRes = await app.inject({
    method: 'GET',
    url: `/groups?cohortId=${COHORT_ID}`,
    headers: { authorization: `Bearer ${unverifiedToken}` },
  });
  assert.equal(unverifiedRes.statusCode, 401);
  assert.deepEqual(unverifiedRes.json(), { error: 'unauthorized' });

  const unknownTokenRes = await app.inject({
    method: 'GET',
    url: `/groups?cohortId=${COHORT_ID}`,
    headers: { authorization: 'Bearer unknown-session-token' },
  });
  assert.equal(unknownTokenRes.statusCode, 401);
  assert.deepEqual(unknownTokenRes.json(), { error: 'unauthorized' });

  for (const token of [studentToken, starostaToken, lecturerToken, adminToken]) {
    const res = await app.inject({
      method: 'GET',
      url: `/groups?cohortId=${COHORT_ID}`,
      headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(res.statusCode, 200);
    assert.equal(res.headers['x-content-type-options'], 'nosniff');
    assert.equal(res.headers['content-security-policy'], "default-src 'none'; frame-ancestors 'none'");
    assert.equal(res.headers['referrer-policy'], 'no-referrer');
    assert.equal(res.headers['strict-transport-security'], 'max-age=31536000');
    assert.equal(res.headers['cache-control'], 'no-store');
    assert.equal(res.json().cohortId, COHORT_ID);
    assert.equal(res.json().groups.length, 2);
  }

  assert.equal(listCalls.length, 4);
});

test('GET /groups forwards filters and cohort fallback and validates query parameters strictly', async (t) => {
  const { app, sessionStore, listCalls } = buildTestHarness(t);
  const studentToken = await sessionStore.issue('user-student', { passwordHash: 'h' });
  const lecturerToken = await sessionStore.issue('user-lecturer', { passwordHash: 'h' });

  const upperCohort = COHORT_ID.toUpperCase();
  const filteredRes = await app.inject({
    method: 'GET',
    url: `/groups?cohortId=${upperCohort}&kind=LAB&parentGroupId=${DEAN_GROUP_ID}`,
    headers: { authorization: `Bearer ${studentToken}` },
  });
  assert.equal(filteredRes.statusCode, 200);
  assert.deepEqual(listCalls[0], {
    callerUserId: 'user-student',
    cohortId: upperCohort,
    kind: 'LAB',
    parentGroupId: DEAN_GROUP_ID,
  });

  const fallbackRes = await app.inject({
    method: 'GET',
    url: '/groups?kind=LANGUAGE',
    headers: { authorization: `Bearer ${studentToken}` },
  });
  assert.equal(fallbackRes.statusCode, 200);
  assert.equal(fallbackRes.json().cohortId, COHORT_ID);
  assert.deepEqual(listCalls[1], {
    callerUserId: 'user-student',
    cohortId: undefined,
    kind: 'LANGUAGE',
    parentGroupId: undefined,
  });

  const noMembershipRes = await app.inject({
    method: 'GET',
    url: '/groups',
    headers: { authorization: `Bearer ${lecturerToken}` },
  });
  assert.equal(noMembershipRes.statusCode, 400);
  assert.deepEqual(noMembershipRes.json(), { error: 'invalid-input' });

  const missingCohortRes = await app.inject({
    method: 'GET',
    url: `/groups?cohortId=${MISSING_ID}`,
    headers: { authorization: `Bearer ${studentToken}` },
  });
  assert.equal(missingCohortRes.statusCode, 404);
  assert.deepEqual(missingCohortRes.json(), { error: 'not-found' });

  const extraQueryRes = await app.inject({
    method: 'GET',
    url: `/groups?cohortId=${COHORT_ID}&extra=unexpected`,
    headers: { authorization: `Bearer ${studentToken}` },
  });
  assert.equal(extraQueryRes.statusCode, 200);
  assert.deepEqual(listCalls[listCalls.length - 1], {
    callerUserId: 'user-student',
    cohortId: COHORT_ID,
    kind: undefined,
    parentGroupId: undefined,
  });

  const callsBeforeBadQueries = listCalls.length;
  const badQueries = [
    '/groups?cohortId=not-a-uuid',
    '/groups?cohortId=',
    `/groups?cohortId=${COHORT_ID}&cohortId=${MISSING_ID}`,
    `/groups?cohortId=${COHORT_ID}&kind=INVALID`,
    `/groups?cohortId=${COHORT_ID}&kind=dean`,
    `/groups?cohortId=${COHORT_ID}&kind=`,
    `/groups?cohortId=${COHORT_ID}&parentGroupId=bad`,
    `/groups?cohortId=${COHORT_ID}&parentGroupId=`,
  ];

  for (const url of badQueries) {
    const res = await app.inject({
      method: 'GET',
      url,
      headers: { authorization: `Bearer ${studentToken}` },
    });
    assert.equal(res.statusCode, 400, url);
    assert.deepEqual(res.json(), { error: 'invalid-input' }, url);
  }

  assert.equal(listCalls.length, callsBeforeBadQueries);
});

test('PUT /users/me/groups enforces authentication and restricts access to student and starosta', async (t) => {
  const { app, sessionStore, saveCalls } = buildTestHarness(t);
  const studentToken = await sessionStore.issue('user-student', { passwordHash: 'h' });
  const starostaToken = await sessionStore.issue('user-starosta', { passwordHash: 'h' });
  const lecturerToken = await sessionStore.issue('user-lecturer', { passwordHash: 'h' });
  const adminToken = await sessionStore.issue('user-admin', { passwordHash: 'h' });

  const validPayload = {
    cohortId: COHORT_ID,
    deanGroupId: DEAN_GROUP_ID,
    labGroupId: LAB_GROUP_ID,
    exerciseGroupId: EXERCISE_GROUP_ID,
    languageGroupId: LANGUAGE_GROUP_ID,
  };

  const unauthRes = await app.inject({
    method: 'PUT',
    url: '/users/me/groups',
    payload: validPayload,
  });
  assert.equal(unauthRes.statusCode, 401);
  assert.deepEqual(unauthRes.json(), { error: 'unauthorized' });

  for (const token of [lecturerToken, adminToken]) {
    const res = await app.inject({
      method: 'PUT',
      url: '/users/me/groups',
      headers: { authorization: `Bearer ${token}` },
      payload: validPayload,
    });
    assert.equal(res.statusCode, 403);
    assert.deepEqual(res.json(), { error: 'forbidden' });
  }
  assert.equal(saveCalls.length, 0);

  const studentRes = await app.inject({
    method: 'PUT',
    url: '/users/me/groups',
    headers: { authorization: `Bearer ${studentToken}` },
    payload: validPayload,
  });
  assert.equal(studentRes.statusCode, 200);
  assert.deepEqual(studentRes.json(), {
    choice: {
      deanGroup: 'GL1',
      labGroup: 'L3',
      exerciseGroup: 'C2',
      languageGroup: 'J1',
    },
    planVersion: 4,
    planHash: 'sha256:testplanhash',
  });
  assert.equal(studentRes.headers['x-content-type-options'], 'nosniff');

  const starostaRes = await app.inject({
    method: 'PUT',
    url: '/users/me/groups',
    headers: { authorization: `Bearer ${starostaToken}` },
    payload: {
      cohortId: COHORT_ID,
      deanGroupId: DEAN_GROUP_ID,
      labGroupId: null,
      exerciseGroupId: null,
      languageGroupId: null,
    },
  });
  assert.equal(starostaRes.statusCode, 200);
  assert.deepEqual(starostaRes.json().choice, {
    deanGroup: 'GL1',
    labGroup: null,
    exerciseGroup: null,
    languageGroup: null,
  });

  const omittedOptionalRes = await app.inject({
    method: 'PUT',
    url: '/users/me/groups',
    headers: { authorization: `Bearer ${studentToken}` },
    payload: {
      cohortId: COHORT_ID.toUpperCase(),
      deanGroupId: DEAN_GROUP_ID.toUpperCase(),
    },
  });
  assert.equal(omittedOptionalRes.statusCode, 200);
  assert.deepEqual(saveCalls[2], {
    userId: 'user-student',
    role: 'student',
    cohortId: COHORT_ID.toUpperCase(),
    deanGroupId: DEAN_GROUP_ID.toUpperCase(),
    labGroupId: null,
    exerciseGroupId: null,
    languageGroupId: null,
  });
});

test('PUT /users/me/groups rejects invalid bodies with 400 invalid-input without touching repo', async (t) => {
  const { app, sessionStore, saveCalls } = buildTestHarness(t);
  const studentToken = await sessionStore.issue('user-student', { passwordHash: 'h' });

  const invalidPayloads: unknown[] = [
    {},
    { cohortId: COHORT_ID },
    { deanGroupId: DEAN_GROUP_ID },
    { cohortId: COHORT_ID, deanGroupId: null },
    { cohortId: 'not-a-uuid', deanGroupId: DEAN_GROUP_ID },
    { cohortId: COHORT_ID, deanGroupId: 'not-a-uuid' },
    { cohortId: COHORT_ID, deanGroupId: DEAN_GROUP_ID, labGroupId: '' },
    { cohortId: COHORT_ID, deanGroupId: DEAN_GROUP_ID, exerciseGroupId: 'bad-uuid' },
    { cohortId: COHORT_ID, deanGroupId: DEAN_GROUP_ID, languageGroupId: 123 },
    ['not', 'an', 'object'],
  ];

  for (const payload of invalidPayloads) {
    const res = await app.inject({
      method: 'PUT',
      url: '/users/me/groups',
      headers: { authorization: `Bearer ${studentToken}` },
      payload: payload as Record<string, unknown>,
    });
    assert.equal(res.statusCode, 400);
    assert.deepEqual(res.json(), { error: 'invalid-input' });
  }

  const emptyBodyRes = await app.inject({
    method: 'PUT',
    url: '/users/me/groups',
    headers: { authorization: `Bearer ${studentToken}` },
  });
  assert.equal(emptyBodyRes.statusCode, 400);
  assert.deepEqual(emptyBodyRes.json(), { error: 'invalid-input' });

  const malformedJsonRes = await app.inject({
    method: 'PUT',
    url: '/users/me/groups',
    headers: {
      authorization: `Bearer ${studentToken}`,
      'content-type': 'application/json',
    },
    payload: '{not-valid-json',
  });
  assert.equal(malformedJsonRes.statusCode, 400);
  assert.deepEqual(malformedJsonRes.json(), { error: 'invalid-input' });

  const nullJsonRes = await app.inject({
    method: 'PUT',
    url: '/users/me/groups',
    headers: {
      authorization: `Bearer ${studentToken}`,
      'content-type': 'application/json',
    },
    payload: 'null',
  });
  assert.equal(nullJsonRes.statusCode, 400);
  assert.deepEqual(nullJsonRes.json(), { error: 'invalid-input' });

  const plainTextRes = await app.inject({
    method: 'PUT',
    url: '/users/me/groups',
    headers: {
      authorization: `Bearer ${studentToken}`,
      'content-type': 'text/plain',
    },
    payload: 'cohortId=123',
  });
  assert.equal(plainTextRes.statusCode, 400);
  assert.deepEqual(plainTextRes.json(), { error: 'invalid-input' });

  assert.equal(saveCalls.length, 0);

  const extraFieldRes = await app.inject({
    method: 'PUT',
    url: '/users/me/groups',
    headers: { authorization: `Bearer ${studentToken}` },
    payload: {
      cohortId: COHORT_ID,
      deanGroupId: DEAN_GROUP_ID,
      extraField: 'nope',
    },
  });
  assert.equal(extraFieldRes.statusCode, 200);
  assert.equal(saveCalls.length, 1);
  assert.deepEqual(saveCalls[0], {
    userId: 'user-student',
    role: 'student',
    cohortId: COHORT_ID,
    deanGroupId: DEAN_GROUP_ID,
    labGroupId: null,
    exerciseGroupId: null,
    languageGroupId: null,
  });
});

test('PUT /users/me/groups maps repository errors to OpenAPI status codes', async (t) => {
  const cases = [
    { repoError: 'already-chosen' as const, expectedStatus: 409 },
    { repoError: 'not-found' as const, expectedStatus: 404 },
    { repoError: 'forbidden' as const, expectedStatus: 403 },
    { repoError: 'invalid-input' as const, expectedStatus: 400 },
  ];

  for (const { repoError, expectedStatus } of cases) {
    const { app, sessionStore } = buildTestHarness(t, {
      saveMyGroups: async () => ({ ok: false, error: repoError }),
    });
    const studentToken = await sessionStore.issue('user-student', { passwordHash: 'h' });

    const res = await app.inject({
      method: 'PUT',
      url: '/users/me/groups',
      headers: { authorization: `Bearer ${studentToken}` },
      payload: {
        cohortId: COHORT_ID,
        deanGroupId: DEAN_GROUP_ID,
      },
    });

    assert.equal(res.statusCode, expectedStatus);
    assert.deepEqual(res.json(), { error: repoError });
  }
});

test('buildApp keeps groups optional so stubAccountDeps callers stay unaffected', async (t) => {
  const { accounts, sessionStore, mailer, verification } = stubAccountDeps();
  const app = buildApp({
    db: { query: async () => ({ rows: [] }) },
    accounts,
    sessionStore,
    mailer,
    verification,
  });
  t.after(() => app.close());

  const groupsRes = await app.inject({ method: 'GET', url: '/groups' });
  assert.equal(groupsRes.statusCode, 404);

  const saveRes = await app.inject({ method: 'PUT', url: '/users/me/groups', payload: {} });
  assert.equal(saveRes.statusCode, 404);
});
