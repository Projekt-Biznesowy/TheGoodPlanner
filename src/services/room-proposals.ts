/**
 * Single room-proposals client entry point used by state providers.
 * Swap the mock export here when the backend provides the room-proposals endpoints.
 */
export { roomProposalsService } from '@/services/room-proposals-mock';
export type {
  RoomProposal,
  RoomProposalDecideResult,
  RoomProposalDecision,
  RoomProposalsListResult,
  RoomProposalsService,
  RoomProposalStatus,
  RoomProposalsUser,
} from '@/services/room-proposals-types';
