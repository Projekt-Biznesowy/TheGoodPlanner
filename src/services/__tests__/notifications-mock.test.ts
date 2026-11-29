import { describe, expect, test } from '@jest/globals';

import { countUnread } from '@/data/notifications';
import { createNotificationsMock } from '@/services/notifications-mock';
import type { AppNotification, NotificationsUser } from '@/services/notifications-types';

const fixedNow = new Date(2026, 10, 27, 13, 0);
const fresh = () => createNotificationsMock({ delayMs: 0, now: () => fixedNow });

const student: NotificationsUser = { id: 'u-1', role: 'student' };
const otherStudent: NotificationsUser = { id: 'u-9', role: 'student' };
const starosta: NotificationsUser = { id: 'u-4', role: 'starosta' };
const lecturer: NotificationsUser = { id: 'u-2', role: 'lecturer' };
const admin: NotificationsUser = { id: 'u-3', role: 'admin' };

async function items(service: ReturnType<typeof fresh>, user: NotificationsUser): Promise<AppNotification[]> {
  const result = await service.list(user);
  if (!result.ok) {
    throw new Error('list failed');
  }
  return result.items;
}

describe('list', () => {
  test('a student gets the six prototype entries with three unread', async () => {
    const list = await items(fresh(), student);
    expect(list).toHaveLength(6);
    expect(countUnread(list)).toBe(3);
    expect(list.map((item) => item.title)).toContain('Zmiana sali · Bazy danych LAB');
  });

  test('a starosta gets the same entries as a student', async () => {
    const service = fresh();
    const forStarosta = await items(service, starosta);
    const forStudent = await items(service, student);
    expect(forStarosta.map((item) => item.id)).toEqual(forStudent.map((item) => item.id));
  });

  test('a lecturer gets the five prototype entries with two unread', async () => {
    const list = await items(fresh(), lecturer);
    expect(list).toHaveLength(5);
    expect(countUnread(list)).toBe(2);
    expect(list.map((item) => item.kind)).toContain('roomProposal');
  });

  test('an admin gets an empty inbox', async () => {
    expect(await fresh().list(admin)).toEqual({ ok: true, items: [] });
  });

  test('entries come newest first', async () => {
    const list = await items(fresh(), student);
    const times = list.map((item) => Date.parse(item.createdAt));
    expect(times).toEqual([...times].sort((a, b) => b - a));
  });

  test('older entries fall on 20 October and 1 October of the academic year', async () => {
    const list = await items(fresh(), student);
    const dates = list.map((item) => new Date(item.createdAt));
    expect(dates.some((date) => date.getFullYear() === 2026 && date.getMonth() === 9 && date.getDate() === 20)).toBe(true);
    expect(dates.some((date) => date.getFullYear() === 2026 && date.getMonth() === 9 && date.getDate() === 1)).toBe(true);
  });
});

describe('marking as read', () => {
  test('a read entry stays read on the next list', async () => {
    const service = fresh();
    await service.markRead(student, 'n1');
    expect(countUnread(await items(service, student))).toBe(2);
  });

  test('marking all leaves no unread entries', async () => {
    const service = fresh();
    await service.markAllRead(student);
    expect(countUnread(await items(service, student))).toBe(0);
  });

  test('one user marking all does not change another user with the same role', async () => {
    const service = fresh();
    await service.markAllRead(student);
    expect(countUnread(await items(service, otherStudent))).toBe(3);
  });

  test('a changed list returned to a caller does not change the stored inbox', async () => {
    const service = fresh();
    const list = await items(service, student);
    list.splice(0, list.length);
    expect(await items(service, student)).toHaveLength(6);
  });
});
