import type { ClassKind } from '@/data/mock-schedule';
import type { AuthUser } from '@/services/auth-types';

/**
 * Contract of the room-proposals service shared between the lecturer day plan (SCRUM-66),
 * the lecturer proposals screen (SCRUM-68), and the starosta proposal form (SCRUM-73).
 * The mock in `room-proposals-mock.ts` implements it now; the backend replaces the mock behind `room-proposals.ts`.
 * Field names follow the SCRUM-47 ERD (`room_proposal`) where applicable.
 */

export type RoomProposalScope = 'occurrence' | 'series';
export type RoomProposalDecision = 'accepted' | 'rejected';
export type RoomProposalStatus = 'pending' | RoomProposalDecision;

export interface RoomProposal {
  id: string;
  /** Matching class in the demo student's schedule, or null when outside the student's plan. */
  studentClassId: string | null;
  /** Matching lecturer class id for SCRUM-38 change notice submission. */
  lecturerClassId: string | null;
  scope: RoomProposalScope;
  classOccurrenceId: string | null;
  classSeriesId: string | null;
  classTitle: string;
  classKind: ClassKind;
  scheduleLabel: string;
  dateLabel: string;
  groupCode: string;
  proposedBy: string;
  proposerName: string;
  currentRoom: string;
  proposedRoom: string;
  proposedRoomSeats: number | null;
  reason: string;
  status: RoomProposalStatus;
  /** ISO date-time. */
  createdAt: string;
  /** User id of the lecturer who decided, null while pending. */
  decidedBy: string | null;
  /** ISO date-time, null while pending. */
  decidedAt: string | null;
}

export interface CreateRoomProposalInput {
  studentClassId: string | null;
  lecturerClassId: string | null;
  scope: RoomProposalScope;
  classOccurrenceId: string | null;
  classSeriesId: string | null;
  classTitle: string;
  classKind: ClassKind;
  scheduleLabel: string;
  dateLabel: string;
  groupCode: string;
  currentRoom: string;
  proposedRoom: string;
  proposedRoomSeats?: number | null;
  reason: string;
}

export type RoomProposalsUser = Pick<AuthUser, 'id' | 'role'> & Partial<Pick<AuthUser, 'name' | 'groups'>>;

export type RoomProposalsListResult =
  | { ok: true; items: RoomProposal[] }
  | { ok: false; error: 'unavailable' };

export type RoomProposalCreateError = 'unavailable' | 'not-allowed' | 'invalid-input';

export type RoomProposalCreateResult =
  | { ok: true; item: RoomProposal }
  | { ok: false; error: RoomProposalCreateError };

export type RoomProposalDecideError = 'not-found' | 'already-decided' | 'not-allowed' | 'unavailable';

export type RoomProposalDecideResult =
  | { ok: true; item: RoomProposal }
  | { ok: false; error: RoomProposalDecideError };

export interface RoomProposalsService {
  list(user: RoomProposalsUser): Promise<RoomProposalsListResult>;
  listForLecturer(user: RoomProposalsUser): Promise<RoomProposalsListResult>;
  listForStarosta(user: RoomProposalsUser): Promise<RoomProposalsListResult>;
  create(user: RoomProposalsUser, input: CreateRoomProposalInput): Promise<RoomProposalCreateResult>;
  /**
   * Accepts a proposal. In the backend, this endpoint must atomically mark the proposal accepted
   * and create the linked `change_notice` (`proposal_id`) + outbox rows in a single PostgreSQL transaction.
   */
  accept(user: RoomProposalsUser, id: string): Promise<RoomProposalDecideResult>;
  reject(user: RoomProposalsUser, id: string): Promise<RoomProposalDecideResult>;
  decide(user: RoomProposalsUser, id: string, decision: RoomProposalDecision): Promise<RoomProposalDecideResult>;
}
