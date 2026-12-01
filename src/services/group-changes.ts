/**
 * Single group-changes client entry point used by the Grupa tab and the starosta panel.
 * Swap the mock export here when the backend provides the group endpoints.
 */
export { groupChangesService } from '@/services/group-changes-mock';
export type {
  ChangeableKind,
  GroupChangeRequest,
  GroupChangesError,
  GroupChangesResult,
  GroupChangesService,
  GroupChangesUser,
  GroupChangeStatus,
  GroupInfo,
  GroupKind,
  GroupMember,
  GroupOption,
  MoveStudentInput,
  MyGroups,
  SendRequestInput,
} from '@/services/group-changes-types';
