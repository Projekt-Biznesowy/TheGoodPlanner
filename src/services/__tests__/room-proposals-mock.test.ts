import { describe, expect, test } from '@jest/globals';

import { INITIAL_CHOICE } from '@/data/groups';
import { countPendingProposals } from '@/data/room-proposals';
import { createRoomProposalsMock } from '@/services/room-proposals-mock';
import type { CreateRoomProposalInput, RoomProposal, RoomProposalsUser } from '@/services/room-proposals-types';

const fixedNow = new Date(2026, 10, 27, 13, 0);
const fresh = (options?: Parameters<typeof createRoomProposalsMock>[0]) =>
  createRoomProposalsMock({ delayMs: 0, now: () => fixedNow, ...options });

const lecturer: RoomProposalsUser = { id: 'u-2', role: 'lecturer', name: 'dr Anna Nowak' };
const student: RoomProposalsUser = { id: 'u-1', role: 'student', name: 'Kasia Wiśniewska', groups: INITIAL_CHOICE };
const starostaGl1: RoomProposalsUser = {
  id: 'u-4',
  role: 'starosta',
  name: 'Marek Zieliński',
  groups: INITIAL_CHOICE,
};
const starostaGl2: RoomProposalsUser = {
  id: 'u-5',
  role: 'starosta',
  name: 'Piotr Lis',
  groups: { ...INITIAL_CHOICE, deanGroup: 'GL2', lab: 'L5', exercise: 'C3' },
};
const admin: RoomProposalsUser = { id: 'u-3', role: 'admin' };

const newProposalInput: CreateRoomProposalInput = {
  studentClassId: 'mon-3',
  lecturerClassId: 'lect-gl1-c2',
  scope: 'occurrence',
  classOccurrenceId: 'occ-mon-3',
  classSeriesId: null,
  classTitle: 'Sieci komputerowe',
  classKind: 'exercise',
  scheduleLabel: 'Pn 12:15–13:45',
  dateLabel: 'Poniedziałek 9.11 · 12:15–13:45',
  groupCode: 'GL1',
  currentRoom: '3.05',
  proposedRoom: '3.09',
  proposedRoomSeats: 34,
  reason: 'W 3.05 brakuje miejsc dla całej grupy.',
};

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

  test('a starosta sees proposals for their own dean group only', async () => {
    const service = fresh();
    const gl1Items = await listItems(service, starostaGl1);
    expect(gl1Items).toHaveLength(1);
    expect(gl1Items[0].groupCode).toBe('GL1');

    const gl2Items = await listItems(service, starostaGl2);
    expect(gl2Items).toEqual([]);
  });

  test('student and admin receive empty proposal lists', async () => {
    const service = fresh();
    expect(await service.list(student)).toEqual({ ok: true, items: [] });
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

describe('create', () => {
  test('starosta can create a proposal that appears for both the starosta and the lecturer', async () => {
    const service = fresh();
    const result = await service.create(starostaGl1, newProposalInput);

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.item.status).toBe('pending');
      expect(result.item.proposedBy).toBe('u-4');
      expect(result.item.proposerName).toBe('Marek Zieliński');
      expect(result.item.proposedRoom).toBe('3.09');
    }

    const lecturerItems = await listItems(service, lecturer);
    expect(lecturerItems).toHaveLength(3);
    expect(lecturerItems[0].classTitle).toBe('Sieci komputerowe');

    const starostaItems = await listItems(service, starostaGl1);
    expect(starostaItems).toHaveLength(2);
    expect(starostaItems[0].status).toBe('pending');
  });

  test('rejects creation by non-starosta users or with missing fields', async () => {
    const service = fresh();
    expect(await service.create(lecturer, newProposalInput)).toEqual({ ok: false, error: 'not-allowed' });
    expect(await service.create(student, newProposalInput)).toEqual({ ok: false, error: 'not-allowed' });
    expect(await service.create(starostaGl1, { ...newProposalInput, proposedRoom: '   ' })).toEqual({
      ok: false,
      error: 'invalid-input',
    });
    expect(await service.create(starostaGl1, { ...newProposalInput, reason: '' })).toEqual({
      ok: false,
      error: 'invalid-input',
    });
  });

  test('supports failure simulation and succeeds on retry', async () => {
    const service = fresh({ failNextCreate: 1 });
    expect(await service.create(starostaGl1, newProposalInput)).toEqual({ ok: false, error: 'unavailable' });
    expect(await listItems(service, lecturer)).toHaveLength(2);

    const retry = await service.create(starostaGl1, newProposalInput);
    expect(retry.ok).toBe(true);
    expect(await listItems(service, lecturer)).toHaveLength(3);
  });
});

describe('accept, reject, and decide across roles', () => {
  test('accepting one of two waiting proposals lowers the pending count to one', async () => {
    const service = fresh();
    const result = await service.accept(lecturer, 'rp-1');

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.item.status).toBe('accepted');
      expect(result.item.decidedBy).toBe('u-2');
      expect(result.item.decidedAt).toBe(fixedNow.toISOString());
    }
    expect(countPendingProposals(await listItems(service, lecturer))).toBe(1);
  });

  test('rejecting a proposal makes it visible as rejected to the starosta', async () => {
    const service = fresh();
    const result = await service.reject(lecturer, 'rp-1');

    expect(result.ok).toBe(true);
    const starostaItems = await listItems(service, starostaGl1);
    expect(starostaItems.find((item) => item.id === 'rp-1')?.status).toBe('rejected');
  });

  test('deciding both waiting proposals lowers the pending count to zero', async () => {
    const service = fresh();
    await service.accept(lecturer, 'rp-1');
    await service.reject(lecturer, 'rp-2');

    expect(countPendingProposals(await listItems(service, lecturer))).toBe(0);
  });

  test('deciding an already decided proposal returns already-decided and keeps the original decision', async () => {
    const service = fresh();
    await service.accept(lecturer, 'rp-1');
    const second = await service.reject(lecturer, 'rp-1');

    expect(second).toEqual({ ok: false, error: 'already-decided' });
    const items = await listItems(service, lecturer);
    expect(items.find((item) => item.id === 'rp-1')?.status).toBe('accepted');
  });

  test('non-lecturer cannot decide and unknown proposal id returns not-found', async () => {
    const service = fresh();
    expect(await service.accept(starostaGl1, 'rp-1')).toEqual({ ok: false, error: 'not-allowed' });
    expect(await service.decide(lecturer, 'missing', 'accepted')).toEqual({ ok: false, error: 'not-found' });
  });
});
