import type { ClassKind } from '@/data/mock-schedule';
import type { AuthUser } from '@/services/auth-types';

/**
 * Contract of the room-proposals service shared between the lecturer day plan (SCRUM-66)
 * and the room-proposals decision screen (SCRUM-68).
 * The mock in `room-proposals-mock.ts` implements it now; the backend replaces the mock behind `room-proposals.ts`.
 * Field names will be aligned with Phase 0 / SCRUM-47 once agreed.
 */

export type RoomProposalDecision = 'accepted' | 'rejected';
export type RoomProposalStatus = 'pending' | RoomProposalDecision;

export interface RoomProposal {
  id: string;
  /** Matching class in the demo student's schedule, or null when outside the student's plan. */
  studentClassId: string | null;
  classTitle: string;
  classKind: ClassKind;
  scheduleLabel: string;
  groupCode: string;
  proposerName: string;
  currentRoom: string;
  proposedRoom: string;
  reason: string;
  status: RoomProposalStatus;
  /** ISO date-time. */
  createdAt: string;
  /** ISO date-time, null while pending. */
  decidedAt: string | null;
}

export type RoomProposalsUser = Pick<AuthUser, 'id' | 'role'>;

export type RoomProposalsListResult =
  | { ok: true; items: RoomProposal[] }
  | { ok: false; error: 'unavailable' };

export type RoomProposalDecideResult =
  | { ok: true; item: RoomProposal }
  | { ok: false; error: 'not-found' | 'already-decided' | 'unavailable' };

export interface RoomProposalsService {
  list(user: RoomProposalsUser): Promise<RoomProposalsListResult>;
  decide(user: RoomProposalsUser, id: string, decision: RoomProposalDecision): Promise<RoomProposalDecideResult>;
}
