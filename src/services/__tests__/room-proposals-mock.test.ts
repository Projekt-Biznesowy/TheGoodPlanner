import { describe, expect, test } from '@jest/globals';

import { countPendingProposals } from '@/data/room-proposals';
import { createRoomProposalsMock } from '@/services/room-proposals-mock';
import type { RoomProposal, RoomProposalsUser } from '@/services/room-proposals-types';

const fixedNow = new Date(2026, 10, 27, 13, 0);
const fresh = () => createRoomProposalsMock({ delayMs: 0, now: () => fixedNow });

const lecturer: RoomProposalsUser = { id: 'u-2', role: 'lecturer' };
const otherLecturer: RoomProposalsUser = { id: 'u-9', role: 'lecturer' };
const student: RoomProposalsUser = { id: 'u-1', role: 'student' };
const starosta: RoomProposalsUser = { id: 'u-4', role: 'starosta' };
const admin: RoomProposalsUser = { id: 'u-3', role: 'admin' };

async function listItems(service: ReturnType<typeof fresh>, user: RoomProposalsUser): Promise<RoomProposal[]> {
  const result = await service.list(user);
  if (!result.ok) {
    throw new Error('list failed');
  }
  return result.items;
}

describe('list', () => {
  test('a lecturer gets the two waiting prototype proposals newest first', async () => {
    const items = await listItems(fresh(), lecturer);
    expect(items).toHaveLength(2);
    expect(countPendingProposals(items)).toBe(2);
    expect(items.map((item) => ({ groupCode: item.groupCode, proposerName: item.proposerName, from: item.currentRoom, to: item.proposedRoom }))).toEqual([
      { groupCode: 'GL1', proposerName: 'Ola Mróz', from: '2.14', to: '3.12' },
      { groupCode: 'GL7', proposerName: 'Bartek Lis', from: '2.14', to: '1.07' },
    ]);
  });

  test('student, starosta, and admin receive empty proposal lists', async () => {
    const service = fresh();
    expect(await service.list(student)).toEqual({ ok: true, items: [] });
    expect(await service.list(starosta)).toEqual({ ok: true, items: [] });
    expect(await service.list(admin)).toEqual({ ok: true, items: [] });
  });

  test('mutating returned list or proposal does not alter stored mock state', async () => {
    const service = fresh();
    const items = await listItems(service, lecturer);
    items[0].status = 'accepted';
    items.splice(0, items.length);

    const reloaded = await listItems(service, lecturer);
    expect(reloaded).toHaveLength(2);
    expect(countPendingProposals(reloaded)).toBe(2);
  });
});

describe('decide', () => {
  test('accepting one of two waiting proposals lowers the pending count to one', async () => {
    const service = fresh();
    const result = await service.decide(lecturer, 'rp-1', 'accepted');

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.item.status).toBe('accepted');
      expect(result.item.decidedAt).toBe(fixedNow.toISOString());
    }
    expect(countPendingProposals(await listItems(service, lecturer))).toBe(1);
  });

  test('rejecting one of two waiting proposals lowers the pending count to one', async () => {
    const service = fresh();
    const result = await service.decide(lecturer, 'rp-2', 'rejected');

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.item.status).toBe('rejected');
    }
    expect(countPendingProposals(await listItems(service, lecturer))).toBe(1);
  });

  test('deciding both waiting proposals lowers the pending count to zero', async () => {
    const service = fresh();
    await service.decide(lecturer, 'rp-1', 'accepted');
    await service.decide(lecturer, 'rp-2', 'rejected');

    expect(countPendingProposals(await listItems(service, lecturer))).toBe(0);
  });

  test('deciding an already decided proposal returns already-decided and keeps the original decision', async () => {
    const service = fresh();
    await service.decide(lecturer, 'rp-1', 'accepted');
    const second = await service.decide(lecturer, 'rp-1', 'rejected');

    expect(second).toEqual({ ok: false, error: 'already-decided' });
    const items = await listItems(service, lecturer);
    expect(items.find((item) => item.id === 'rp-1')?.status).toBe('accepted');
  });

  test('deciding an unknown proposal id returns not-found', async () => {
    const service = fresh();
    expect(await service.decide(lecturer, 'missing', 'accepted')).toEqual({ ok: false, error: 'not-found' });
  });

  test('one lecturer decision does not affect another lecturer state', async () => {
    const service = fresh();
    await service.decide(lecturer, 'rp-1', 'accepted');

    expect(countPendingProposals(await listItems(service, lecturer))).toBe(1);
    expect(countPendingProposals(await listItems(service, otherLecturer))).toBe(2);
  });
});
