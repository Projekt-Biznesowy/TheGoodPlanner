import { describe, expect, test } from '@jest/globals';

import { INITIAL_CHOICE } from '@/data/groups';
import { createGroupMessagesMock } from '@/services/group-messages-mock';
import type { GroupMessagesUser } from '@/services/group-messages-types';
import { createNotificationsMock } from '@/services/notifications-mock';

const fixedNow = new Date(2026, 10, 27, 13, 0);

const lecturer: GroupMessagesUser = { id: 'u-2', role: 'lecturer', name: 'dr Anna Nowak' };
const starostaGl1: GroupMessagesUser = {
  id: 'u-4',
  role: 'starosta',
  name: 'Marek Zieliński',
  groups: INITIAL_CHOICE,
};
const starostaGl2: GroupMessagesUser = {
  id: 'u-5',
  role: 'starosta',
  name: 'Piotr Lis',
  groups: { ...INITIAL_CHOICE, deanGroup: 'GL2', lab: 'L5', exercise: 'C3' },
};
const student: GroupMessagesUser = { id: 'u-1', role: 'student', name: 'Kasia Wiśniewska', groups: INITIAL_CHOICE };
const admin: GroupMessagesUser = { id: 'u-3', role: 'admin', name: 'Admin' };

describe('listRecipients', () => {
  test('lecturer gets their class groups and counts', async () => {
    const service = createGroupMessagesMock({ delayMs: 0 });
    const result = await service.listRecipients(lecturer);

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.recipients.map((r) => r.id)).toEqual(['lect-gl1-l3', 'lect-gl7', 'lect-hd']);
      expect(result.recipients.map((r) => r.memberCount)).toEqual([16, 20, 64]);
    }
  });

  test('starosta gets only their own dean group and its subgroups with aligned counts', async () => {
    const service = createGroupMessagesMock({ delayMs: 0 });
    const gl1 = await service.listRecipients(starostaGl1);
    expect(gl1.ok).toBe(true);
    if (gl1.ok) {
      expect(gl1.recipients.map((r) => r.groupCode)).toEqual(['GL1', 'L1', 'L2', 'L3', 'L4', 'C1', 'C2']);
      expect(gl1.recipients[0]).toMatchObject({ label: 'Cała GL1', memberCount: 62 });
      expect(gl1.recipients.find((r) => r.groupCode === 'L3')?.memberCount).toBe(16);
    }

    const gl2 = await service.listRecipients(starostaGl2);
    expect(gl2.ok).toBe(true);
    if (gl2.ok) {
      expect(gl2.recipients.map((r) => r.groupCode)).toEqual(['GL2', 'L5', 'L6', 'L7', 'L8', 'C3', 'C4']);
      expect(gl2.recipients.some((r) => r.groupCode === 'GL1' || r.groupCode === 'L3')).toBe(false);
    }
  });

  test('student and admin are not allowed to list message recipients', async () => {
    const service = createGroupMessagesMock({ delayMs: 0 });
    expect(await service.listRecipients(student)).toEqual({ ok: false, error: 'not-allowed' });
    expect(await service.listRecipients(admin)).toEqual({ ok: false, error: 'not-allowed' });
  });
});

describe('send and inbox delivery', () => {
  test('rejects empty body, missing recipients, and unauthorized recipients', async () => {
    const service = createGroupMessagesMock({ delayMs: 0 });
    expect(await service.send(lecturer, { recipientIds: ['lect-gl1-l3'], body: '   ' })).toEqual({
      ok: false,
      error: 'invalid-input',
    });
    expect(await service.send(lecturer, { recipientIds: [], body: 'Zajęcia o 10:30' })).toEqual({
      ok: false,
      error: 'invalid-input',
    });
    expect(await service.send(starostaGl1, { recipientIds: ['subgroup-L5'], body: 'Hej' })).toEqual({
      ok: false,
      error: 'invalid-input',
    });
    expect(await service.send(student, { recipientIds: ['lect-gl1-l3'], body: 'Hej' })).toEqual({
      ok: false,
      error: 'not-allowed',
    });
  });

  test('supports simulated failure and succeeds on retry', async () => {
    const inbox = createNotificationsMock({ delayMs: 0, now: () => fixedNow });
    const service = createGroupMessagesMock({
      delayMs: 0,
      now: () => fixedNow,
      failNext: 1,
      onDeliver: (item, codes) => inbox.deliver(item, codes),
    });

    const first = await service.send(lecturer, {
      recipientIds: ['lect-gl1-l3'],
      body: 'Spóźnię się 10 minut.',
    });
    expect(first).toEqual({ ok: false, error: 'unavailable' });

    const retry = await service.send(lecturer, {
      recipientIds: ['lect-gl1-l3'],
      body: 'Spóźnię się 10 minut.',
    });
    expect(retry.ok).toBe(true);
    if (retry.ok) {
      expect(retry.message.recipientCount).toBe(16);
    }

    const studentInbox = await inbox.list({ id: 'u-1', role: 'student', groups: INITIAL_CHOICE });
    expect(studentInbox.ok).toBe(true);
    if (studentInbox.ok) {
      expect(studentInbox.items[0]).toMatchObject({
        kind: 'message',
        body: 'Spóźnię się 10 minut.',
      });
    }
  });

  test('delivering a subgroup message reaches students in that subgroup and excludes other subgroups', async () => {
    const inbox = createNotificationsMock({ delayMs: 0, now: () => fixedNow });
    const service = createGroupMessagesMock({
      delayMs: 0,
      now: () => fixedNow,
      onDeliver: (item, codes) => inbox.deliver(item, codes),
    });

    const sent = await service.send(starostaGl1, {
      recipientIds: ['subgroup-L3'],
      body: 'Przynieście kable na lab L3.',
    });
    expect(sent.ok).toBe(true);

    const l3Inbox = await inbox.list({ id: 'u-1', role: 'student', groups: INITIAL_CHOICE });
    expect(l3Inbox.ok && l3Inbox.items.some((i) => i.body === 'Przynieście kable na lab L3.')).toBe(true);

    const l1Inbox = await inbox.list({
      id: 's-l1',
      role: 'student',
      groups: { ...INITIAL_CHOICE, lab: 'L1', exercise: 'C1' },
    });
    expect(l1Inbox.ok && l1Inbox.items.some((i) => i.body === 'Przynieście kable na lab L3.')).toBe(false);
  });
});
