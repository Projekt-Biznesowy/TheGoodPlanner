import { describe, expect, test } from '@jest/globals';

import { INITIAL_CHOICE } from '@/data/groups';
import { createGroupChangesMock } from '@/services/group-changes-mock';
import type { GroupChangesResult, GroupChangesUser } from '@/services/group-changes-types';

const NOW = new Date(2026, 11, 1, 10);
const fresh = () => createGroupChangesMock({ delayMs: 0, now: () => NOW });

const kasia: GroupChangesUser = { id: 'u-1', role: 'student', name: 'Kasia Wiśniewska', groups: { ...INITIAL_CHOICE } };
const marek: GroupChangesUser = { id: 'u-4', role: 'starosta', name: 'Marek Zieliński', groups: { ...INITIAL_CHOICE } };
const gl2Student: GroupChangesUser = {
  id: 'u-8',
  role: 'student',
  name: 'Ola Nowa',
  groups: { field: INITIAL_CHOICE.field, deanGroup: 'GL2', lab: 'L5', exercise: 'C3' },
};
const gl3Student: GroupChangesUser = {
  id: 'u-9',
  role: 'student',
  name: 'Jan Trzeci',
  groups: { field: INITIAL_CHOICE.field, deanGroup: 'GL3', lab: 'L9', exercise: 'C5' },
};

function valueOf<T>(result: GroupChangesResult<T>): T {
  if (!result.ok) {
    throw new Error(`expected ok, got ${result.error}`);
  }
  return result.value;
}

function sizeOf(groups: { code: string; size: number }[], code: string): number | undefined {
  return groups.find((group) => group.code === code)?.size;
}

describe('getMyGroups', () => {
  test('returns the groups, sizes, targets and starosta of the demo student', async () => {
    const mine = valueOf(await fresh().getMyGroups(kasia));

    expect(mine.choice).toEqual(INITIAL_CHOICE);
    expect(mine.groups.map((group) => group.code)).toEqual(['GL1', 'L3', 'C2', 'B2']);
    expect(mine.groups.map((group) => group.size)).toEqual([62, 16, 31, 18]);
    expect(mine.options.lab).toEqual([
      { code: 'L1', size: 16, capacity: 16, full: true },
      { code: 'L2', size: 15, capacity: 16, full: false },
      { code: 'L4', size: 15, capacity: 16, full: false },
    ]);
    expect(mine.options.exercise).toEqual([{ code: 'C1', size: 31, capacity: 32, full: false }]);
    expect(mine.starostaName).toBe('Marek Zieliński');
  });

  test('a user without groups gets no-groups', async () => {
    await expect(fresh().getMyGroups({ ...kasia, groups: null })).resolves.toEqual({ ok: false, error: 'no-groups' });
  });

  test('a group without a starosta has no starosta name and cannot send', async () => {
    const service = fresh();
    expect(valueOf(await service.getMyGroups(gl2Student)).starostaName).toBeNull();
    await expect(service.sendRequest(gl2Student, { kind: 'lab', toGroup: 'L6', reason: null })).resolves.toEqual({
      ok: false,
      error: 'no-starosta',
    });
  });

  test('the session groups apply until the service changes them', async () => {
    const mine = valueOf(await fresh().getMyGroups({ ...kasia, groups: gl2Student.groups }));
    expect(mine.choice.deanGroup).toBe('GL2');
  });
});

describe('groups picked from the imported plan', () => {
  const planStudent: GroupChangesUser = {
    id: 'u-new',
    role: 'student',
    name: 'Nowy Student',
    groups: {
      field: 'Informatyka, I st. sem. 1',
      deanGroup: 'GL3',
      lab: 'GL3',
      exercise: 'C2',
      plan: {
        cohortId: 'inf-zima-2026-2027:i-st-sem-1',
        groups: [
          { code: 'GL3', kind: 'lab', label: 'GL3' },
          { code: 'C2', kind: 'exercise', label: 'C2 (GL3+GL4)' },
          { code: 'J1', kind: 'language', label: 'grupa językowa J1 (mieszana)' },
        ],
      },
    },
  };

  test('lists the picked plan groups with no demo targets or starosta', async () => {
    const mine = valueOf(await fresh().getMyGroups(planStudent));
    expect(mine.choice).toEqual(planStudent.groups);
    expect(mine.groups.map((group) => [group.code, group.kind, group.name])).toEqual([
      ['GL3', 'lab', 'Grupa laboratoryjna GL3'],
      ['C2', 'exercise', 'Ćwiczenia C2'],
      ['J1', 'language', 'Grupa językowa J1'],
    ]);
    expect(mine.options).toEqual({ lab: [], exercise: [] });
    expect(mine.starostaName).toBeNull();
  });

  test('plan students stay out of the demo starosta members, even with the same code', async () => {
    const service = fresh();
    const gl1PlanStudent: GroupChangesUser = {
      ...planStudent,
      groups: { ...planStudent.groups!, deanGroup: 'GL1', lab: 'GL1' },
    };
    await service.getMyGroups(gl1PlanStudent);
    const members = valueOf(await service.listMembers(marek));
    expect(members.map((member) => member.id)).not.toContain('u-new');
  });

  test('a request on plan groups is refused', async () => {
    await expect(fresh().sendRequest(planStudent, { kind: 'lab', toGroup: 'L10', reason: null })).resolves.toEqual({
      ok: false,
      error: 'invalid-target',
    });
  });
});

describe('student requests', () => {
  test('the demo student starts with one rejected request', async () => {
    const requests = await fresh().listMyRequests(kasia);
    expect(requests.map((item) => [item.id, item.status])).toEqual([['r-1', 'rejected']]);
  });

  test('sending creates a pending request and blocks a second one', async () => {
    const service = fresh();
    const sent = valueOf(await service.sendRequest(kasia, { kind: 'lab', toGroup: 'L4', reason: 'Kolizja' }));

    expect(sent).toMatchObject({
      status: 'pending',
      fromGroup: 'L3',
      toGroup: 'L4',
      studentName: 'Kasia Wiśniewska',
      reason: 'Kolizja',
      createdAt: NOW.toISOString(),
    });
    await expect(service.sendRequest(kasia, { kind: 'exercise', toGroup: 'C1', reason: null })).resolves.toEqual({
      ok: false,
      error: 'request-pending',
    });
  });

  test.each([
    ['a lab code as exercises', { kind: 'exercise' as const, toGroup: 'L4' }],
    ['the current lab', { kind: 'lab' as const, toGroup: 'L3' }],
    ['a lab of another dean group', { kind: 'lab' as const, toGroup: 'L5' }],
  ])('%s is an invalid target', async (_name, input) => {
    await expect(fresh().sendRequest(kasia, { ...input, reason: null })).resolves.toEqual({
      ok: false,
      error: 'invalid-target',
    });
  });

  test('cancelling frees the form, only once and only for own requests', async () => {
    const service = fresh();
    const sent = valueOf(await service.sendRequest(kasia, { kind: 'lab', toGroup: 'L4', reason: null }));

    const cancelled = valueOf(await service.cancelRequest(kasia, sent.id));
    expect(cancelled).toMatchObject({ status: 'cancelled', decidedBy: null, decidedAt: NOW.toISOString() });
    await expect(service.cancelRequest(kasia, sent.id)).resolves.toEqual({ ok: false, error: 'not-pending' });
    await expect(service.cancelRequest(kasia, 'r-2')).resolves.toEqual({ ok: false, error: 'not-found' });
    expect((await service.sendRequest(kasia, { kind: 'lab', toGroup: 'L2', reason: null })).ok).toBe(true);
  });

  test('changing a returned request does not change the service', async () => {
    const service = fresh();
    const [first] = await service.listMyRequests(kasia);
    first.status = 'accepted';
    expect((await service.listMyRequests(kasia))[0].status).toBe('rejected');
  });
});

describe('starosta methods', () => {
  test('the starosta lists the requests of the group, newest first', async () => {
    const requests = valueOf(await fresh().listRequests(marek));
    expect(requests.map((item) => item.id)).toEqual(['r-3', 'r-2', 'r-1']);
  });

  test('a student cannot use the starosta methods', async () => {
    const service = fresh();
    await expect(service.listRequests(kasia)).resolves.toEqual({ ok: false, error: 'not-allowed' });
    await expect(service.listMembers(kasia)).resolves.toEqual({ ok: false, error: 'not-allowed' });
    await expect(service.approve(kasia, 'r-2')).resolves.toEqual({ ok: false, error: 'not-allowed' });
    await expect(service.moveStudent(kasia, { studentId: 's-5', kind: 'lab', toGroup: 'L4' })).resolves.toEqual({
      ok: false,
      error: 'not-allowed',
    });
  });

  test('approving into a full subgroup is blocked', async () => {
    await expect(fresh().approve(marek, 'r-3')).resolves.toEqual({ ok: false, error: 'group-full' });
  });

  test('approving moves the student even when their session still has the old lab', async () => {
    const service = fresh();
    const sent = valueOf(await service.sendRequest(kasia, { kind: 'lab', toGroup: 'L4', reason: null }));

    const approved = valueOf(await service.approve(marek, sent.id));
    expect(approved).toMatchObject({ status: 'accepted', decidedBy: 'u-4', decidedAt: NOW.toISOString() });

    const mine = valueOf(await service.getMyGroups(kasia));
    expect(kasia.groups?.lab).toBe('L3');
    expect(mine.choice.lab).toBe('L4');
    expect(sizeOf(mine.groups, 'L4')).toBe(16);
    expect(mine.options.lab.find((option) => option.code === 'L3')).toMatchObject({ size: 15, full: false });
    expect((await service.listMyRequests(kasia)).find((item) => item.id === sent.id)?.status).toBe('accepted');
    await expect(service.approve(marek, sent.id)).resolves.toEqual({ ok: false, error: 'not-pending' });
  });

  test('a request cannot be approved after the student signs in again with another group choice', async () => {
    const service = fresh();
    const sent = valueOf(await service.sendRequest(kasia, { kind: 'lab', toGroup: 'L4', reason: null }));
    await service.getMyGroups({ ...kasia, groups: gl2Student.groups });

    await expect(service.approve(marek, sent.id)).resolves.toEqual({ ok: false, error: 'invalid-target' });
    const mine = valueOf(await service.getMyGroups({ ...kasia, groups: gl2Student.groups }));
    expect(mine.choice).toEqual(gl2Student.groups);
    expect(valueOf(await service.getMyGroups(kasia)).options.lab.find((option) => option.code === 'L4')?.size).toBe(15);
  });

  test('rejecting keeps the student in their group', async () => {
    const service = fresh();
    expect(valueOf(await service.reject(marek, 'r-2'))).toMatchObject({ status: 'rejected', decidedBy: 'u-4' });
    const tomek = valueOf(await service.listMembers(marek)).find((member) => member.id === 's-6');
    expect(tomek?.choice.exercise).toBe('C2');
  });

  test('unknown requests, own requests and other groups are refused', async () => {
    const service = fresh();
    await expect(service.approve(marek, 'r-nope')).resolves.toEqual({ ok: false, error: 'not-found' });

    const own = valueOf(await service.sendRequest(marek, { kind: 'lab', toGroup: 'L2', reason: null }));
    await expect(service.approve(marek, own.id)).resolves.toEqual({ ok: false, error: 'own-request' });
    await expect(service.reject(marek, own.id)).resolves.toEqual({ ok: false, error: 'own-request' });

    const other = valueOf(await service.sendRequest(gl3Student, { kind: 'lab', toGroup: 'L10', reason: null }));
    await expect(service.approve(marek, other.id)).resolves.toEqual({ ok: false, error: 'not-allowed' });
  });

  test('the starosta moves a student between subgroups', async () => {
    const service = fresh();
    expect(valueOf(await service.moveStudent(marek, { studentId: 's-5', kind: 'lab', toGroup: 'L4' })).lab).toBe('L4');
    const igor = valueOf(await service.listMembers(marek)).find((member) => member.id === 's-5');
    expect(igor?.choice.lab).toBe('L4');
  });

  test('moving is refused for a full group, the starosta, unknown people and the same group', async () => {
    const service = fresh();
    await expect(service.moveStudent(marek, { studentId: 's-5', kind: 'lab', toGroup: 'L1' })).resolves.toEqual({
      ok: false,
      error: 'group-full',
    });
    await expect(service.moveStudent(marek, { studentId: 'u-4', kind: 'lab', toGroup: 'L4' })).resolves.toEqual({
      ok: false,
      error: 'own-request',
    });
    await expect(service.moveStudent(marek, { studentId: 'nie-ma', kind: 'lab', toGroup: 'L4' })).resolves.toEqual({
      ok: false,
      error: 'not-found',
    });
    await expect(service.moveStudent(marek, { studentId: 's-4', kind: 'lab', toGroup: 'L2' })).resolves.toEqual({
      ok: false,
      error: 'invalid-target',
    });
  });

  test('the starosta sees the 13 members of GL1 in alphabetical order', async () => {
    const members = valueOf(await fresh().listMembers(marek));
    const names = members.map((member) => member.name);

    expect(members).toHaveLength(13);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, 'pl')));
    expect(members.map((member) => member.id)).toEqual(expect.arrayContaining(['u-1', 'u-4']));
  });
});

describe('starosta panel flow', () => {
  test('moving someone out of a full lab frees a seat for an approval', async () => {
    const service = fresh();

    expect(await service.approve(marek, 'r-3')).toEqual({ ok: false, error: 'group-full' });

    valueOf(await service.moveStudent(marek, { studentId: 's-7', kind: 'lab', toGroup: 'L4' }));
    const afterMove = valueOf(await service.getMyGroups(marek));
    expect(sizeOf(afterMove.groups, 'L3')).toBe(15);
    expect(sizeOf(afterMove.options.lab, 'L4')).toBe(16);

    expect(valueOf(await service.approve(marek, 'r-3')).status).toBe('accepted');
    const members = valueOf(await service.listMembers(marek));
    expect(members.find((member) => member.id === 's-4')?.choice.lab).toBe('L3');
    expect(valueOf(await service.listRequests(marek)).find((request) => request.id === 'r-3')?.status).toBe('accepted');
  });
});
