import { describe, expect, test } from '@jest/globals';

import type { ScheduleDay } from '@/data/mock-schedule';
import { mapMyPlanResponse } from '@/data/plan-mapper';
import { createPlanMock, scenarioFromEnv } from '@/services/plan-mock';

const FIXED_NOW = () => new Date('2026-11-09T09:00:00.000Z');

describe('scenarioFromEnv', () => {
  test('reads known scenarios and falls back to ready for missing or unknown values', () => {
    expect(scenarioFromEnv('loading')).toBe('loading');
    expect(scenarioFromEnv('first-offline')).toBe('first-offline');
    expect(scenarioFromEnv('error')).toBe('error');
    expect(scenarioFromEnv('ready')).toBe('ready');
    expect(scenarioFromEnv(undefined)).toBe('ready');
    expect(scenarioFromEnv('unexpected')).toBe('ready');
  });
});

describe('createPlanMock', () => {
  test('returns full-semester student plan with week A/B parity and maps cleanly through mapMyPlanResponse', async () => {
    const service = createPlanMock({ delayMs: 0, now: FIXED_NOW });

    const result = await service.getMyPlan('mock-token-1');
    expect(result.ok).toBe(true);
    if (!result.ok || result.status !== 'ok') {
      throw new Error('Expected ok plan response');
    }

    expect(result.planVersion).toBe(1);
    expect(result.planHash).toMatch(/^sha256:/);
    expect(result.etag).toBe(`"${result.planHash}"`);
    expect(result.data.groups.deanGroup).toBe('GL1');
    expect(result.data.occurrences.length).toBeGreaterThan(14);
    expect(result.data.occurrences.some((occ) => occ.date === '2026-11-13' && occ.recurrence === 'WEEK_A')).toBe(true);
    expect(result.data.occurrences.some((occ) => occ.date === '2026-11-20' && occ.recurrence === 'WEEK_A')).toBe(false);

    const mapped = mapMyPlanResponse(result.data, { weekMonday: '2026-11-09' });
    expect(mapped.groupsLabel).toBe('Z Twoich grup: GL1 · lab L3');
    expect(mapped.days[0].classes[0].startTime).toBe('8:30');
    expect(mapped.days[0].classes[1].changeKind).toBe('room');
  });

  test('scopes occurrences to requested weekStart and returns empty list outside the semester', async () => {
    const service = createPlanMock({ delayMs: 0, now: FIXED_NOW });

    const singleWeek = await service.getMyPlan('mock-token-1', { weekStart: '2026-11-16' });
    expect(singleWeek.ok).toBe(true);
    if (!singleWeek.ok || singleWeek.status !== 'ok') {
      throw new Error('Expected ok plan response');
    }
    expect(singleWeek.data.occurrences.every((occ) => occ.date >= '2026-11-16' && occ.date <= '2026-11-22')).toBe(
      true,
    );
    expect(singleWeek.data.occurrences.some((occ) => occ.subjectName === 'Projekt zespołowy')).toBe(false);

    const outOfSemester = await service.getMyPlan('mock-token-1', { weekStart: '2026-08-03' });
    expect(outOfSemester.ok).toBe(true);
    if (!outOfSemester.ok || outOfSemester.status !== 'ok') {
      throw new Error('Expected ok plan response');
    }
    expect(outOfSemester.data.occurrences).toEqual([]);
  });

  test('supports If-None-Match returning not-modified for matching hash or ETag and full plan on mismatch', async () => {
    const serviceV1 = createPlanMock({ delayMs: 0, now: FIXED_NOW, planVersion: 1 });
    const first = await serviceV1.getMyPlan('mock-token-1');
    if (!first.ok || first.status !== 'ok') {
      throw new Error('Expected initial plan');
    }

    const notModifiedByHash = await serviceV1.getMyPlan('mock-token-1', { ifNoneMatch: first.planHash });
    expect(notModifiedByHash).toEqual({
      ok: true,
      status: 'not-modified',
      etag: first.etag,
      planVersion: 1,
      planHash: first.planHash,
    });

    const notModifiedByWeakEtag = await serviceV1.getMyPlan('mock-token-1', {
      ifNoneMatch: `W/"${first.planHash}"`,
    });
    expect(notModifiedByWeakEtag.ok && notModifiedByWeakEtag.status).toBe('not-modified');

    const serviceV2 = createPlanMock({ delayMs: 0, now: FIXED_NOW, planVersion: 2 });
    const updated = await serviceV2.getMyPlan('mock-token-1', { ifNoneMatch: first.planHash });
    expect(updated.ok && updated.status).toBe('ok');
    if (updated.ok && updated.status === 'ok') {
      expect(updated.planVersion).toBe(2);
      expect(updated.planHash).not.toBe(first.planHash);
    }
  });

  test('supports custom schedule templates ready for SCRUM-95 studentPlanTemplate output', async () => {
    const customTemplate: ScheduleDay[] = [
      {
        id: 'mon',
        date: '2026-11-09',
        shortLabel: 'Pn',
        dayNumber: '9',
        fullDateLabel: 'Poniedziałek, 9 listopada',
        classes: [
          {
            id: 'inf-1#0-0',
            startTime: '7:30',
            endTime: '9:00',
            kind: 'lab',
            title: 'Języki programowania',
            room: 's. L1',
            lecturer: 'dr Jan Kowalski',
          },
        ],
      },
    ];
    const service = createPlanMock({
      delayMs: 0,
      now: FIXED_NOW,
      resolveStudentDays: (token) => (token === 'custom-tok' ? customTemplate : null),
    });

    const res = await service.getMyPlan('custom-tok', { weekStart: '2026-11-09' });
    expect(res.ok).toBe(true);
    if (!res.ok || res.status !== 'ok') {
      throw new Error('Expected custom template plan');
    }
    expect(res.data.occurrences).toHaveLength(1);
    expect(res.data.occurrences[0].id).toBe('inf-1#0-0');
    expect(res.data.occurrences[0].seriesId).toBe('inf-1#0-0');
    expect(res.data.occurrences[0].startTime).toBe('07:30');
    expect(res.data.occurrences[0].roomCode).toBe('L1');
  });

  test('a class with date rules from the plan file meets only on its dates', async () => {
    const template: ScheduleDay[] = [
      {
        id: 'mon',
        date: '2026-11-09',
        shortLabel: 'Pn',
        dayNumber: '9',
        fullDateLabel: 'Poniedziałek, 9 listopada',
        classes: [
          {
            id: 'inf-1#0-0',
            startTime: '7:30',
            endTime: '9:00',
            kind: 'exercise',
            title: 'Fizyka',
            room: 's. P1',
            lecturer: 'dr Jan Kowalski',
            groupLabel: 'C2',
            dates: { only: ['2026-11-16', '2026-11-30'] },
          },
        ],
      },
    ];
    const service = createPlanMock({ delayMs: 0, now: FIXED_NOW, resolveStudentDays: () => template });

    const res = await service.getMyPlan('mock-token-u-9-1');
    if (!res.ok || res.status !== 'ok') {
      throw new Error('Expected a plan');
    }
    expect(res.data.occurrences.map((occurrence) => occurrence.date)).toEqual(['2026-11-16', '2026-11-30']);
    expect(res.data.occurrences.every((occurrence) => occurrence.groupLabel === 'C2')).toBe(true);
  });

  test('returns matching planVersion and lecturer plan from demo data', async () => {
    const service = createPlanMock({ delayMs: 0, now: FIXED_NOW, planVersion: 3 });

    const [myPlan, version, lecturerPlan] = await Promise.all([
      service.getMyPlan('tok-1'),
      service.getPlanVersion('tok-1'),
      service.getLecturerPlan('tok-2', { weekStart: '2026-11-09' }),
    ]);

    expect(myPlan.ok && myPlan.planVersion).toBe(3);
    expect(version).toEqual({
      ok: true,
      planVersion: 3,
      planHash: myPlan.ok ? myPlan.planHash : '',
      data: {
        cohortId: '11111111-1111-4111-8111-111111111101',
        planVersion: 3,
        planHash: myPlan.ok ? myPlan.planHash : '',
        updatedAt: '2026-11-09T09:00:00.000Z',
      },
    });

    expect(lecturerPlan.ok).toBe(true);
    if (!lecturerPlan.ok) {
      throw new Error('Expected lecturer plan');
    }
    expect(lecturerPlan.data.displayName).toBe('dr Anna Nowak');
    expect(lecturerPlan.data.occurrences.some((occ) => occ.id === 'lect-gl7')).toBe(true);
    expect(lecturerPlan.data.occurrences.some((occ) => occ.id === 'mon-4' && occ.deliveryMode === 'ONLINE')).toBe(true);
  });

  test('handles unauthorized tokens, error scenarios, and AbortSignal cancellation cleanly', async () => {
    const ready = createPlanMock({ delayMs: 0, scenario: 'ready' });
    expect(await ready.getPlanVersion('   ')).toEqual({ ok: false, error: 'unauthorized' });
    expect(await ready.getMyPlan('')).toEqual({ ok: false, error: 'unauthorized' });
    expect(await ready.getLecturerPlan('')).toEqual({ ok: false, error: 'unauthorized' });

    const offline = createPlanMock({ delayMs: 0, scenario: 'first-offline' });
    expect(await offline.getMyPlan('tok-1')).toEqual({ ok: false, error: 'network-error' });
    expect(await offline.getPlanVersion('tok-1')).toEqual({ ok: false, error: 'network-error' });

    const failing = createPlanMock({ delayMs: 0, scenario: 'error' });
    expect(await failing.getMyPlan('tok-1')).toEqual({ ok: false, error: 'unavailable' });
    expect(await failing.getLecturerPlan('tok-1')).toEqual({ ok: false, error: 'unavailable' });

    const loading = createPlanMock({ delayMs: 0, scenario: 'loading' });
    const controller = new AbortController();
    const pending = loading.getMyPlan('tok-1', { signal: controller.signal });
    controller.abort();
    expect(await pending).toEqual({ ok: false, error: 'network-error' });
  });
});
