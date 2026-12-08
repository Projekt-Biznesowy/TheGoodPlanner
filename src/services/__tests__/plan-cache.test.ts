import { beforeEach, describe, expect, jest, test } from '@jest/globals';

import { personalizationKey } from '@/data/plan-personalization';
import { clearCachedPlan, loadCachedPlan, saveCachedPlan } from '@/services/plan-cache';
import {
  clearCachedPlan as clearWebCachedPlan,
  loadCachedPlan as loadWebCachedPlan,
  saveCachedPlan as saveWebCachedPlan,
} from '@/services/plan-cache.web';
import {
  type CachedLecturerPlanEnvelope,
  type CachedStudentPlanEnvelope,
  PLAN_CACHE_DIR_NAME,
  PLAN_CACHE_SCHEMA_VERSION,
  parseCachedPlan,
  planCacheFileName,
  planCacheWebKey,
  resolvePlanCacheUserKey,
  serializeCachedPlan,
} from '@/services/plan-cache-parse';
import type { LecturerPlanResponse, MyPlanResponse } from '@/services/plan-types';

const mockDirectories = new Set<string>();
const mockFiles = new Map<string, string>();
let mockThrowOnRead = false;
let mockThrowOnWrite = false;
let mockThrowOnMove = false;
let mockThrowOnDelete = false;
let mockThrowOnDirCreate = false;
let mockWriteHook: ((uri: string, content: string) => Promise<void>) | null = null;

jest.mock('expo-file-system', () => {
  const joinUri = (parts: (string | { uri: string })[]): string => {
    const rawParts = parts.map((part) => (typeof part === 'string' ? part : part.uri));
    return rawParts
      .join('/')
      .replace(/\/+/g, '/')
      .replace(/^file:\//, 'file:///');
  };

  class MockDirectory {
    readonly uri: string;

    constructor(...uris: (string | { uri: string })[]) {
      this.uri = joinUri(uris);
    }

    get exists(): boolean {
      return mockDirectories.has(this.uri);
    }

    create(): void {
      if (mockThrowOnDirCreate) {
        throw new Error('Cannot create directory');
      }
      mockDirectories.add(this.uri);
    }
  }

  class MockFile {
    uri: string;

    constructor(...uris: (string | { uri: string })[]) {
      this.uri = joinUri(uris);
    }

    get exists(): boolean {
      return mockFiles.has(this.uri);
    }

    create(): void {
      if (!mockFiles.has(this.uri)) {
        mockFiles.set(this.uri, '');
      }
    }

    async write(content: string): Promise<void> {
      if (mockWriteHook) {
        await mockWriteHook(this.uri, content);
      }
      if (mockThrowOnWrite) {
        throw new Error('ENOSPC: no space left on device');
      }
      mockFiles.set(this.uri, content);
    }

    async text(): Promise<string> {
      if (mockThrowOnRead) {
        throw new Error('EACCES: permission denied');
      }
      const value = mockFiles.get(this.uri);
      if (value === undefined) {
        throw new Error('ENOENT: file not found');
      }
      return value;
    }

    async move(destination: MockFile, options?: { overwrite?: boolean }): Promise<void> {
      if (mockThrowOnMove) {
        throw new Error('EXDEV: failed to move temp file');
      }
      const content = mockFiles.get(this.uri);
      if (content === undefined) {
        throw new Error('ENOENT: source missing');
      }
      if (!options?.overwrite && mockFiles.has(destination.uri)) {
        throw new Error('EEXIST: destination exists');
      }
      mockFiles.set(destination.uri, content);
      mockFiles.delete(this.uri);
      this.uri = destination.uri;
    }

    delete(): void {
      if (mockThrowOnDelete) {
        throw new Error('EPERM: cannot delete file');
      }
      mockFiles.delete(this.uri);
    }
  }

  return {
    Directory: MockDirectory,
    File: MockFile,
    Paths: {
      document: new MockDirectory('file:///documents'),
    },
  };
});

const studentUser = { id: 'u-1', email: 'jan.kowalski@student.pk.edu.pl' };
const starostaUser = { id: 'u-4', email: 'marek.z@student.pk.edu.pl' };
const lecturerUser = { id: 'u-2', email: 'anna.nowak@pk.edu.pl' };

const studentUserKey = personalizationKey(studentUser);
const starostaUserKey = personalizationKey(starostaUser);
const lecturerUserKey = personalizationKey(lecturerUser);

const makeStudentPlan = (overrides: Partial<MyPlanResponse> = {}): MyPlanResponse => ({
  planVersion: 3,
  planHash: 'sha256:plan-v3',
  savedAt: '2026-12-07T09:00:00.000Z',
  cohort: {
    id: 'cohort-1',
    facultyCode: 'WIiT',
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
    exerciseGroup: null,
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
      id: 'occ-1',
      seriesId: 'series-1',
      date: '2026-12-07',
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
    {
      id: 'occ-2',
      seriesId: 'series-2',
      date: '2026-12-07',
      weekday: 1,
      startTime: '10:15',
      endTime: '11:45',
      kind: 'LAB',
      subjectName: 'Hurtownie danych',
      subjectCode: 'HD',
      roomCode: 'Zdalnie',
      lecturerName: 'dr Anna Nowak',
      deliveryMode: 'ONLINE',
      recurrence: 'WEEK_A',
      status: 'CHANGED',
      teamsLink: 'https://teams.microsoft.com/l/meetup-join/hd',
      groupLabel: 'GL1 · L3',
      changeNotice: {
        id: 'notice-1',
        kind: 'ROOM_CHANGE',
        scope: 'OCCURRENCE',
        comment: 'Przeniesione na Teams',
      },
    },
  ],
  personalization: {
    addedSeriesIds: ['series-extra'],
    hiddenSeriesIds: ['series-hidden'],
  },
  ...overrides,
});

const makeLecturerPlan = (overrides: Partial<LecturerPlanResponse> = {}): LecturerPlanResponse => ({
  lecturerId: 'lect-1',
  displayName: 'dr Anna Nowak',
  planVersion: 2,
  planHash: 'sha256:lect-v2',
  updatedAt: '2026-12-07T08:15:00.000Z',
  occurrences: [
    {
      id: 'lect-occ-1',
      seriesId: 'series-hd',
      date: '2026-12-07',
      weekday: 1,
      startTime: '10:15',
      endTime: '11:45',
      kind: 'LECTURE_LAB',
      subjectName: 'Hurtownie danych',
      subjectCode: 'HD',
      roomCode: '2.14',
      lecturerName: 'dr Anna Nowak',
      deliveryMode: 'IN_PERSON',
      recurrence: 'WEEKLY',
      status: 'SCHEDULED',
      teamsLink: null,
      groupLabel: 'GL1 · L3',
      changeNotice: null,
    },
  ],
  ...overrides,
});

const makeStudentEnvelope = (
  overrides: Partial<CachedStudentPlanEnvelope> = {},
): CachedStudentPlanEnvelope => ({
  schemaVersion: PLAN_CACHE_SCHEMA_VERSION,
  userKey: studentUserKey,
  role: 'student',
  planVersion: 3,
  planHash: 'sha256:plan-v3',
  savedAt: '2026-12-07T09:00:00.000Z',
  lastSyncedAt: '2026-12-07T09:05:00.000Z',
  plan: makeStudentPlan(),
  ...overrides,
});

const makeLecturerEnvelope = (
  overrides: Partial<CachedLecturerPlanEnvelope> = {},
): CachedLecturerPlanEnvelope => ({
  schemaVersion: PLAN_CACHE_SCHEMA_VERSION,
  userKey: lecturerUserKey,
  role: 'lecturer',
  planVersion: 2,
  planHash: 'sha256:lect-v2',
  savedAt: '2026-12-07T08:15:00.000Z',
  lastSyncedAt: '2026-12-07T08:20:00.000Z',
  plan: makeLecturerPlan(),
  ...overrides,
});

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.get(key) ?? null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, value);
    },
  };
}

describe('plan-cache-parse', () => {
  test('round-trips valid version 1 envelopes for student, starosta, and lecturer', () => {
    const studentEnvelope = makeStudentEnvelope();
    const starostaEnvelope = makeStudentEnvelope({ userKey: starostaUserKey, role: 'starosta' });
    const lecturerEnvelope = makeLecturerEnvelope();

    expect(parseCachedPlan(serializeCachedPlan(studentEnvelope), studentUserKey)).toEqual(studentEnvelope);
    expect(parseCachedPlan(serializeCachedPlan(starostaEnvelope), starostaUserKey)).toEqual(starostaEnvelope);
    expect(parseCachedPlan(serializeCachedPlan(lecturerEnvelope), lecturerUserKey)).toEqual(lecturerEnvelope);
  });

  test('resolves user keys and produces filesystem-safe distinct cache keys per user', () => {
    expect(resolvePlanCacheUserKey(studentUser)).toBe(studentUserKey);
    expect(resolvePlanCacheUserKey(studentUserKey)).toBe(studentUserKey);
    expect(resolvePlanCacheUserKey('   ')).toBeNull();

    const firstName = planCacheFileName('u-1|jan.kowalski@student.pk.edu.pl');
    const secondName = planCacheFileName('u-1|jan.kowalski@student.pk.edu.pl.other');
    const thirdName = planCacheFileName('u-1_jan.kowalski@student.pk.edu.pl');

    expect(firstName).toMatch(/^plan-[a-zA-Z0-9_-]+-[0-9a-f]{16}\.json$/);
    expect(firstName).not.toBe(secondName);
    expect(firstName).not.toBe(thirdName);
    expect(planCacheWebKey('u-1|a@pk.edu.pl')).not.toBe(planCacheWebKey('u-1|b@pk.edu.pl'));
  });

  test('rejects missing, malformed, old-schema, or cross-user payloads by returning null', () => {
    const valid = makeStudentEnvelope();
    const validRaw = serializeCachedPlan(valid)!;

    expect(parseCachedPlan(null)).toBeNull();
    expect(parseCachedPlan('')).toBeNull();
    expect(parseCachedPlan('   ')).toBeNull();
    expect(parseCachedPlan('{broken-json')).toBeNull();
    expect(parseCachedPlan('[]')).toBeNull();
    expect(parseCachedPlan(validRaw, starostaUserKey)).toBeNull();

    expect(parseCachedPlan(JSON.stringify({ ...valid, schemaVersion: 0 }))).toBeNull();
    expect(parseCachedPlan(JSON.stringify({ ...valid, schemaVersion: 2 }))).toBeNull();
    expect(parseCachedPlan(JSON.stringify({ ...valid, schemaVersion: '1' }))).toBeNull();
    expect(parseCachedPlan(JSON.stringify({ ...valid, role: 'admin' }))).toBeNull();
    expect(parseCachedPlan(JSON.stringify({ ...valid, planVersion: -1 }))).toBeNull();
    expect(parseCachedPlan(JSON.stringify({ ...valid, planVersion: 1.5 }))).toBeNull();
    expect(parseCachedPlan(JSON.stringify({ ...valid, savedAt: '' }))).toBeNull();
    expect(parseCachedPlan(JSON.stringify({ ...valid, lastSyncedAt: '   ' }))).toBeNull();
    expect(parseCachedPlan(JSON.stringify({ ...valid, role: 'lecturer' }))).toBeNull();
    expect(parseCachedPlan(JSON.stringify({ ...makeLecturerEnvelope(), role: 'student' }))).toBeNull();
  });

  test('rejects the whole cache entry if any occurrence inside the plan is malformed', () => {
    const brokenOccurrencePlan = makeStudentPlan({
      occurrences: [
        makeStudentPlan().occurrences[0],
        { ...makeStudentPlan().occurrences[1], weekday: 9 },
      ],
    });
    const raw = JSON.stringify({
      ...makeStudentEnvelope(),
      plan: brokenOccurrencePlan,
    });

    expect(parseCachedPlan(raw, studentUserKey)).toBeNull();
  });

  test('returns null from serializeCachedPlan when envelope metadata is invalid', () => {
    const invalid = makeStudentEnvelope({ userKey: '   ' });
    expect(serializeCachedPlan(invalid)).toBeNull();
  });

  test('rejects empty identifiers, empty semester dates, and non-integer or non-positive semester numbers', () => {
    const base = makeStudentEnvelope();
    const baseOcc = base.plan.occurrences[0];

    expect(
      parseCachedPlan(
        JSON.stringify({
          ...base,
          plan: { ...base.plan, occurrences: [{ ...baseOcc, id: '   ' }] },
        }),
        studentUserKey,
      ),
    ).toBeNull();
    expect(
      parseCachedPlan(
        JSON.stringify({
          ...base,
          plan: { ...base.plan, semester: { ...base.plan.semester, startDate: '' } },
        }),
        studentUserKey,
      ),
    ).toBeNull();
    expect(
      parseCachedPlan(
        JSON.stringify({
          ...base,
          plan: { ...base.plan, cohort: { ...base.plan.cohort, semester: 0 } },
        }),
        studentUserKey,
      ),
    ).toBeNull();
    expect(
      parseCachedPlan(
        JSON.stringify({
          ...base,
          plan: { ...base.plan, cohort: { ...base.plan.cohort, semester: 2.5 } },
        }),
        studentUserKey,
      ),
    ).toBeNull();
  });
});

describe('native plan-cache (expo-file-system)', () => {
  beforeEach(() => {
    mockDirectories.clear();
    mockFiles.clear();
    mockDirectories.add('file:///documents');
    mockThrowOnRead = false;
    mockThrowOnWrite = false;
    mockThrowOnMove = false;
    mockThrowOnDelete = false;
    mockThrowOnDirCreate = false;
    mockWriteHook = null;
  });

  test('writes, reads, and clears a versioned plan envelope without leaving temp files', async () => {
    const envelope = makeStudentEnvelope();
    await saveCachedPlan(envelope);

    const expectedUri = `file:///documents/${PLAN_CACHE_DIR_NAME}/${planCacheFileName(studentUserKey)}`;
    expect(mockFiles.has(expectedUri)).toBe(true);
    expect(Array.from(mockFiles.keys()).some((uri) => uri.endsWith('.tmp'))).toBe(false);

    await expect(loadCachedPlan(studentUser)).resolves.toEqual(envelope);
    await expect(loadCachedPlan(studentUserKey)).resolves.toEqual(envelope);

    await clearCachedPlan(studentUser);
    expect(mockFiles.has(expectedUri)).toBe(false);
    await expect(loadCachedPlan(studentUser)).resolves.toBeNull();
  });

  test('serializes concurrent saveCachedPlan writes per userKey with unique temp files so the newer write wins', async () => {
    const v1 = makeStudentEnvelope({ planVersion: 1, planHash: 'sha256:v1' });
    const v2 = makeStudentEnvelope({
      planVersion: 2,
      planHash: 'sha256:v2',
      lastSyncedAt: '2026-12-07T11:00:00.000Z',
    });

    let releaseFirstWrite!: () => void;
    const firstWriteBlocked = new Promise<void>((resolve) => {
      releaseFirstWrite = resolve;
    });
    const writeUris: string[] = [];
    let writeCount = 0;

    mockWriteHook = async (uri) => {
      writeUris.push(uri);
      writeCount++;
      if (writeCount === 1) {
        await firstWriteBlocked;
      }
    };

    const firstSave = saveCachedPlan(v1);
    const secondSave = saveCachedPlan(v2);

    await Promise.resolve();
    await Promise.resolve();
    expect(writeCount).toBe(1);

    releaseFirstWrite();
    await Promise.all([firstSave, secondSave]);

    expect(writeUris).toHaveLength(2);
    expect(writeUris[0]).not.toBe(writeUris[1]);
    expect(Array.from(mockFiles.keys()).some((uri) => uri.endsWith('.tmp'))).toBe(false);
    await expect(loadCachedPlan(studentUser)).resolves.toEqual(v2);
  });

  test('replaces the whole plan atomically and preserves the previous valid copy if writing or moving fails', async () => {
    const v3 = makeStudentEnvelope({ planVersion: 3, planHash: 'sha256:v3' });
    await saveCachedPlan(v3);

    const v4 = makeStudentEnvelope({
      planVersion: 4,
      planHash: 'sha256:v4',
      lastSyncedAt: '2026-12-07T10:00:00.000Z',
      plan: makeStudentPlan({
        planVersion: 4,
        planHash: 'sha256:v4',
        savedAt: '2026-12-07T10:00:00.000Z',
        occurrences: [],
      }),
    });
    await saveCachedPlan(v4);
    await expect(loadCachedPlan(studentUser)).resolves.toEqual(v4);

    mockThrowOnWrite = true;
    await saveCachedPlan(makeStudentEnvelope({ planVersion: 5, planHash: 'sha256:v5' }));
    mockThrowOnWrite = false;

    const targetUri = `file:///documents/${PLAN_CACHE_DIR_NAME}/${planCacheFileName(studentUserKey)}`;
    expect(mockFiles.has(`${targetUri}.tmp`)).toBe(false);
    await expect(loadCachedPlan(studentUser)).resolves.toEqual(v4);

    mockThrowOnMove = true;
    await saveCachedPlan(makeStudentEnvelope({ planVersion: 6, planHash: 'sha256:v6' }));
    mockThrowOnMove = false;

    expect(mockFiles.has(`${targetUri}.tmp`)).toBe(false);
    await expect(loadCachedPlan(studentUser)).resolves.toEqual(v4);
  });

  test('isolates cached plans per user and rejects mismatched userKey inside a file', async () => {
    const reusedIdOtherUser = { id: 'u-1', email: 'nowa.osoba@student.pk.edu.pl' };
    const reusedIdOtherKey = personalizationKey(reusedIdOtherUser);

    const studentEnv = makeStudentEnvelope();
    const otherEnv = makeStudentEnvelope({
      userKey: reusedIdOtherKey,
      planVersion: 9,
      planHash: 'sha256:other',
      plan: makeStudentPlan({ planVersion: 9, planHash: 'sha256:other' }),
    });
    const lecturerEnv = makeLecturerEnvelope();

    await saveCachedPlan(studentEnv);
    await saveCachedPlan(otherEnv);
    await saveCachedPlan(lecturerEnv);

    await expect(loadCachedPlan(studentUser)).resolves.toEqual(studentEnv);
    await expect(loadCachedPlan(reusedIdOtherUser)).resolves.toEqual(otherEnv);
    await expect(loadCachedPlan(lecturerUser)).resolves.toEqual(lecturerEnv);

    await clearCachedPlan(studentUser);
    await expect(loadCachedPlan(studentUser)).resolves.toBeNull();
    await expect(loadCachedPlan(reusedIdOtherUser)).resolves.toEqual(otherEnv);
    await expect(loadCachedPlan(lecturerUser)).resolves.toEqual(lecturerEnv);

    const otherUri = `file:///documents/${PLAN_CACHE_DIR_NAME}/${planCacheFileName(reusedIdOtherKey)}`;
    mockFiles.set(otherUri, serializeCachedPlan(studentEnv)!);
    await expect(loadCachedPlan(reusedIdOtherUser)).resolves.toBeNull();
  });

  test('returns null on corrupted or old-schema cache files and never throws on filesystem errors', async () => {
    const fileUri = `file:///documents/${PLAN_CACHE_DIR_NAME}/${planCacheFileName(studentUserKey)}`;
    mockDirectories.add(`file:///documents/${PLAN_CACHE_DIR_NAME}`);

    mockFiles.set(fileUri, '{corrupted');
    await expect(loadCachedPlan(studentUser)).resolves.toBeNull();

    mockFiles.set(fileUri, JSON.stringify({ ...makeStudentEnvelope(), schemaVersion: 0 }));
    await expect(loadCachedPlan(studentUser)).resolves.toBeNull();

    mockFiles.set(fileUri, serializeCachedPlan(makeStudentEnvelope())!);
    mockThrowOnRead = true;
    await expect(loadCachedPlan(studentUser)).resolves.toBeNull();
    mockThrowOnRead = false;

    mockThrowOnDelete = true;
    await expect(clearCachedPlan(studentUser)).resolves.toBeUndefined();
    mockThrowOnDelete = false;

    mockDirectories.delete(`file:///documents/${PLAN_CACHE_DIR_NAME}`);
    mockThrowOnDirCreate = true;
    await expect(saveCachedPlan(makeStudentEnvelope())).resolves.toBeUndefined();
  });
});

describe('web plan-cache (localStorage)', () => {
  const originalLocalStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');

  const setGlobalLocalStorage = (storage: Storage | undefined) => {
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      writable: true,
      value: storage,
    });
  };

  beforeEach(() => {
    if (originalLocalStorage) {
      Object.defineProperty(globalThis, 'localStorage', originalLocalStorage);
    } else {
      delete (globalThis as Record<string, unknown>).localStorage;
    }
  });

  test('saves, updates lastSyncedAt, isolates users, and clears only the target user in localStorage', async () => {
    const storage = createMemoryStorage();
    storage.setItem('thegoodplanner.session.v1', '{"token":"keep"}');
    setGlobalLocalStorage(storage);

    const initial = makeStudentEnvelope();
    const lecturer = makeLecturerEnvelope();

    await saveWebCachedPlan(initial);
    await saveWebCachedPlan(lecturer);

    await expect(loadWebCachedPlan(studentUser)).resolves.toEqual(initial);
    await expect(loadWebCachedPlan(lecturerUser)).resolves.toEqual(lecturer);

    const refreshed: CachedStudentPlanEnvelope = {
      ...initial,
      lastSyncedAt: '2026-12-07T11:30:00.000Z',
    };
    await saveWebCachedPlan(refreshed);
    await expect(loadWebCachedPlan(studentUser)).resolves.toEqual(refreshed);

    await clearWebCachedPlan(studentUser);
    await expect(loadWebCachedPlan(studentUser)).resolves.toBeNull();
    await expect(loadWebCachedPlan(lecturerUser)).resolves.toEqual(lecturer);
    expect(storage.getItem('thegoodplanner.session.v1')).toBe('{"token":"keep"}');
  });

  test('returns null on malformed or old-schema localStorage values', async () => {
    const storage = createMemoryStorage();
    setGlobalLocalStorage(storage);

    storage.setItem(planCacheWebKey(studentUserKey), '{bad');
    await expect(loadWebCachedPlan(studentUser)).resolves.toBeNull();

    storage.setItem(
      planCacheWebKey(studentUserKey),
      JSON.stringify({ ...makeStudentEnvelope(), schemaVersion: 99 }),
    );
    await expect(loadWebCachedPlan(studentUser)).resolves.toBeNull();
  });

  test('handles SSR and throwing localStorage implementations without throwing', async () => {
    setGlobalLocalStorage(undefined);
    await expect(saveWebCachedPlan(makeStudentEnvelope())).resolves.toBeUndefined();
    await expect(loadWebCachedPlan(studentUser)).resolves.toBeNull();
    await expect(clearWebCachedPlan(studentUser)).resolves.toBeUndefined();

    const throwingStorage: Storage = {
      length: 0,
      clear: () => {},
      key: () => null,
      getItem: () => {
        throw new Error('SecurityError');
      },
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
      removeItem: () => {
        throw new Error('SecurityError');
      },
    };
    setGlobalLocalStorage(throwingStorage);
    await expect(saveWebCachedPlan(makeStudentEnvelope())).resolves.toBeUndefined();
    await expect(loadWebCachedPlan(studentUser)).resolves.toBeNull();
    await expect(clearWebCachedPlan(studentUser)).resolves.toBeUndefined();
  });
});
