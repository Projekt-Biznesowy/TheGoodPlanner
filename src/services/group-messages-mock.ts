import { exerciseCodes, labCodes } from '@/data/groups';
import { baseGroupSize } from '@/data/mock-group-changes';
import type {
  GroupMessageRecipient,
  GroupMessageSendError,
  GroupMessagesService,
  GroupMessagesUser,
  SentGroupMessage,
} from '@/services/group-messages-types';
import { deliverMockNotification } from '@/services/notifications-mock';
import type { AppNotification } from '@/services/notifications-types';

interface GroupMessagesMockOptions {
  delayMs?: number;
  now?: () => Date;
  shouldFail?: boolean;
  failNext?: number;
  sendError?: GroupMessageSendError;
  onDeliver?: (item: AppNotification, groupCodes: string[]) => void;
}

const LECTURER_RECIPIENTS: GroupMessageRecipient[] = [
  {
    id: 'lect-gl1-l3',
    label: 'Bazy danych LAB · GL1 L3',
    groupCode: 'L3',
    parentGroupCode: null,
    memberCount: 16,
    classSeriesId: 'lect-gl1-l3',
  },
  {
    id: 'lect-gl7',
    label: 'Bazy danych LAB · GL7',
    groupCode: 'GL7',
    parentGroupCode: null,
    memberCount: 20,
    classSeriesId: 'lect-gl7',
  },
  {
    id: 'lect-hd',
    label: 'Hurtownie danych WYK · GL1',
    groupCode: 'GL1',
    parentGroupCode: null,
    memberCount: 64,
    classSeriesId: 'lect-hd',
  },
];

function starostaRecipientsFor(user: GroupMessagesUser): GroupMessageRecipient[] {
  const deanGroup = user.groups?.deanGroup ?? 'GL1';
  const labs = labCodes(deanGroup);
  const exercises = exerciseCodes(deanGroup);

  return [
    {
      id: `group-${deanGroup}`,
      label: `Cała ${deanGroup}`,
      groupCode: deanGroup,
      parentGroupCode: null,
      memberCount: baseGroupSize(deanGroup, deanGroup),
      classSeriesId: null,
    },
    ...labs.map((code) => ({
      id: `subgroup-${code}`,
      label: code,
      groupCode: code,
      parentGroupCode: deanGroup,
      memberCount: baseGroupSize(deanGroup, code),
      classSeriesId: null,
    })),
    ...exercises.map((code) => ({
      id: `subgroup-${code}`,
      label: code,
      groupCode: code,
      parentGroupCode: deanGroup,
      memberCount: baseGroupSize(deanGroup, code),
      classSeriesId: null,
    })),
  ];
}

function recipientsFor(user: GroupMessagesUser): GroupMessageRecipient[] | null {
  switch (user.role) {
    case 'lecturer':
      return LECTURER_RECIPIENTS.map((item) => ({ ...item }));
    case 'starosta':
      return starostaRecipientsFor(user);
    case 'student':
    case 'admin':
      return null;
  }
}

function countRecipients(selected: GroupMessageRecipient[]): number {
  const wholeGroups = new Set(
    selected.filter((r) => r.parentGroupCode === null && r.id === `group-${r.groupCode}`).map((r) => r.groupCode),
  );
  return selected.reduce((sum, recipient) => {
    if (recipient.parentGroupCode && wholeGroups.has(recipient.parentGroupCode)) {
      return sum;
    }
    return sum + recipient.memberCount;
  }, 0);
}

function notificationTitle(user: GroupMessagesUser, selected: GroupMessageRecipient[]): string {
  const codes = selected.map((r) => r.groupCode);
  if (codes.length === 1) {
    return `Komunikat dla ${codes[0]}`;
  }
  if (user.role === 'starosta') {
    const deanGroup = user.groups?.deanGroup ?? 'GL1';
    return `Komunikat dla ${deanGroup}`;
  }
  return `Komunikat (${codes.join(', ')})`;
}

function notificationSource(user: GroupMessagesUser): string {
  const name = user.name?.trim() || (user.role === 'lecturer' ? 'Prowadzący' : 'Starosta');
  if (user.role === 'starosta') {
    const deanGroup = user.groups?.deanGroup ?? 'GL1';
    return `${name}, starosta ${deanGroup} · push`;
  }
  return `${name} · push`;
}

/** In-memory group-messages service with configurable failure simulation and mock inbox delivery. */
export function createGroupMessagesMock({
  delayMs = 300,
  now = () => new Date(),
  shouldFail = false,
  failNext = 0,
  sendError = 'unavailable',
  onDeliver = deliverMockNotification,
}: GroupMessagesMockOptions = {}): GroupMessagesService {
  let remainingFailures = failNext;
  let nextSequence = 1;

  const wait = () =>
    delayMs > 0 ? new Promise<void>((resolve) => setTimeout(resolve, delayMs)) : Promise.resolve();

  return {
    async listRecipients(user) {
      await wait();
      const allowed = recipientsFor(user);
      if (!allowed) {
        return { ok: false, error: 'not-allowed' };
      }
      return { ok: true, recipients: allowed };
    },

    async send(user, input) {
      await wait();
      const allowed = recipientsFor(user);
      if (!allowed) {
        return { ok: false, error: 'not-allowed' };
      }

      const body = input.body.trim();
      const selectedIds = Array.from(new Set(input.recipientIds));
      const allowedById = new Map(allowed.map((r) => [r.id, r]));
      const selected = selectedIds
        .map((id) => allowedById.get(id))
        .filter((item): item is GroupMessageRecipient => item !== undefined);

      if (!body || selected.length === 0 || selected.length !== selectedIds.length) {
        return { ok: false, error: 'invalid-input' };
      }

      if (shouldFail || remainingFailures > 0) {
        if (remainingFailures > 0) {
          remainingFailures -= 1;
        }
        return { ok: false, error: sendError };
      }

      const id = `gm-${nextSequence}`;
      nextSequence += 1;
      const createdAt = now().toISOString();

      const message: SentGroupMessage = {
        id,
        authorId: user.id,
        studentGroupIds: selected.filter((r) => !r.classSeriesId).map((r) => r.id),
        classSeriesIds: selected.map((r) => r.classSeriesId).filter((v): v is string => v !== null),
        recipientCount: countRecipients(selected),
        body,
        createdAt,
      };

      const notification: AppNotification = {
        id: `msg-${id}`,
        kind: 'message',
        title: notificationTitle(user, selected),
        body,
        source: notificationSource(user),
        createdAt,
        readAt: null,
      };

      onDeliver(
        notification,
        selected.map((r) => r.groupCode),
      );

      return { ok: true, message };
    },
  };
}

export const groupMessagesService = createGroupMessagesMock();
