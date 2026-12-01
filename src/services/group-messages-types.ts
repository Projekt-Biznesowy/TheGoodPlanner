import type { AuthUser } from '@/services/auth-types';

/**
 * Contract of the group-messages service shared by the lecturer (SCRUM-69)
 * and starosta (SCRUM-74) message screens.
 * Field names follow the SCRUM-47 ERD (`group_message`).
 */

export interface GroupMessageRecipient {
  id: string;
  label: string;
  groupCode: string;
  parentGroupCode: string | null;
  memberCount: number;
  classSeriesId: string | null;
}

export interface SendGroupMessageInput {
  recipientIds: string[];
  body: string;
}

export interface SentGroupMessage {
  id: string;
  authorId: string;
  studentGroupIds: string[];
  classSeriesIds: string[];
  recipientCount: number;
  body: string;
  createdAt: string;
}

export type GroupMessageSendError = 'unavailable' | 'not-allowed' | 'invalid-input';

export type ListRecipientsResult =
  | { ok: true; recipients: GroupMessageRecipient[] }
  | { ok: false; error: 'unavailable' | 'not-allowed' };

export type SendGroupMessageResult =
  | { ok: true; message: SentGroupMessage }
  | { ok: false; error: GroupMessageSendError };

export type GroupMessagesUser = Pick<AuthUser, 'id' | 'role'> & Partial<Pick<AuthUser, 'name' | 'groups'>>;

export interface GroupMessagesService {
  listRecipients(user: GroupMessagesUser): Promise<ListRecipientsResult>;
  send(user: GroupMessagesUser, input: SendGroupMessageInput): Promise<SendGroupMessageResult>;
}
