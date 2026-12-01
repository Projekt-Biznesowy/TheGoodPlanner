/**
 * Single room-proposals client entry point used by state providers.
 * Swap the mock export here when the backend provides the room-proposals endpoints.
 */
export { createRoomProposalsMock, roomProposalsService } from '@/services/room-proposals-mock';
export type {
  CreateRoomProposalInput,
  RoomProposal,
  RoomProposalCreateError,
  RoomProposalCreateResult,
  RoomProposalDecideError,
  RoomProposalDecideResult,
  RoomProposalDecision,
  RoomProposalScope,
  RoomProposalsListResult,
  RoomProposalsService,
  RoomProposalStatus,
  RoomProposalsUser,
} from '@/services/room-proposals-types';
