/**
 * Single group-messages client entry point used by the shared GroupMessageForm (SCRUM-69, SCRUM-74).
 * Swap the mock export here when the backend provides the group-messages endpoints.
 */
export { createGroupMessagesMock, groupMessagesService } from '@/services/group-messages-mock';
export type {
  GroupMessageRecipient,
  GroupMessageSendError,
  GroupMessagesService,
  GroupMessagesUser,
  ListRecipientsResult,
  SendGroupMessageInput,
  SendGroupMessageResult,
  SentGroupMessage,
} from '@/services/group-messages-types';
