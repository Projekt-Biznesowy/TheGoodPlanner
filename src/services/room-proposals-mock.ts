import { buildInitialMockRoomProposals } from '@/data/mock-room-proposals';
import { decideProposal } from '@/data/room-proposals';
import type {
  CreateRoomProposalInput,
  RoomProposal,
  RoomProposalCreateError,
  RoomProposalDecideError,
  RoomProposalDecideResult,
  RoomProposalDecision,
  RoomProposalsListResult,
  RoomProposalsService,
  RoomProposalsUser,
} from '@/services/room-proposals-types';

interface RoomProposalsMockOptions {
  /** Simulated network delay, so screens can show their loading state. */
  delayMs?: number;
  now?: () => Date;
  shouldFailCreate?: boolean;
  failNextCreate?: number;
  createError?: RoomProposalCreateError;
  shouldFailDecide?: boolean;
  failNextDecide?: number;
  decideError?: RoomProposalDecideError;
}

function cloneProposal(item: RoomProposal): RoomProposal {
  return { ...item };
}

function sortNewestFirst(items: RoomProposal[]): RoomProposal[] {
  return [...items].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
}

function starostaGroupCode(user: RoomProposalsUser): string {
  return user.groups?.deanGroup ?? 'GL1';
}

/**
 * Shared in-memory room-proposals service across roles (lecturer ↔ starosta).
 * Decisions by the lecturer appear immediately for the starosta, and starosta proposals appear for the lecturer.
 */
export function createRoomProposalsMock({
  delayMs = 300,
  now = () => new Date(),
  shouldFailCreate = false,
  failNextCreate = 0,
  createError = 'unavailable',
  shouldFailDecide = false,
  failNextDecide = 0,
  decideError = 'unavailable',
}: RoomProposalsMockOptions = {}): RoomProposalsService {
  let proposals: RoomProposal[] | null = null;
  let remainingCreateFailures = failNextCreate;
  let remainingDecideFailures = failNextDecide;
  let nextSequence = 100;

  const wait = () =>
    delayMs > 0 ? new Promise<void>((resolve) => setTimeout(resolve, delayMs)) : Promise.resolve();

  const store = (): RoomProposal[] => {
    if (!proposals) {
      proposals = buildInitialMockRoomProposals(now());
    }
    return proposals;
  };

  const listForLecturer = async (user: RoomProposalsUser): Promise<RoomProposalsListResult> => {
    await wait();
    if (user.role !== 'lecturer') {
      return { ok: true, items: [] };
    }
    return { ok: true, items: sortNewestFirst(store()).map(cloneProposal) };
  };

  const listForStarosta = async (user: RoomProposalsUser): Promise<RoomProposalsListResult> => {
    await wait();
    if (user.role !== 'starosta') {
      return { ok: true, items: [] };
    }
    const groupCode = starostaGroupCode(user);
    const own = store().filter((item) => item.proposedBy === user.id || item.groupCode === groupCode);
    return { ok: true, items: sortNewestFirst(own).map(cloneProposal) };
  };

  const decide = async (
    user: RoomProposalsUser,
    id: string,
    decision: RoomProposalDecision,
  ): Promise<RoomProposalDecideResult> => {
    await wait();
    if (user.role !== 'lecturer') {
      return { ok: false, error: 'not-allowed' };
    }
    if (shouldFailDecide || remainingDecideFailures > 0) {
      if (remainingDecideFailures > 0) {
        remainingDecideFailures -= 1;
      }
      return { ok: false, error: decideError };
    }
    const current = store();
    const target = current.find((item) => item.id === id);
    if (!target) {
      return { ok: false, error: 'not-found' };
    }
    if (target.status !== 'pending') {
      return { ok: false, error: 'already-decided' };
    }
    const next = decideProposal(current, id, decision, now(), user.id);
    proposals = next;
    const updated = next.find((item) => item.id === id);
    if (!updated) {
      return { ok: false, error: 'not-found' };
    }
    return { ok: true, item: cloneProposal(updated) };
  };

  return {
    async list(user) {
      if (user.role === 'lecturer') {
        return listForLecturer(user);
      }
      if (user.role === 'starosta') {
        return listForStarosta(user);
      }
      await wait();
      return { ok: true, items: [] };
    },

    listForLecturer,
    listForStarosta,

    async create(user, input: CreateRoomProposalInput) {
      await wait();
      if (user.role !== 'starosta') {
        return { ok: false, error: 'not-allowed' };
      }
      if (shouldFailCreate || remainingCreateFailures > 0) {
        if (remainingCreateFailures > 0) {
          remainingCreateFailures -= 1;
        }
        return { ok: false, error: createError };
      }
      const proposedRoom = input.proposedRoom.trim();
      const reason = input.reason.trim();
      if (!proposedRoom || !reason || !input.classTitle.trim() || !input.groupCode.trim()) {
        return { ok: false, error: 'invalid-input' };
      }

      nextSequence += 1;
      const created: RoomProposal = {
        id: `rp-${nextSequence}`,
        studentClassId: input.studentClassId,
        lecturerClassId: input.lecturerClassId,
        scope: input.scope,
        classOccurrenceId: input.classOccurrenceId,
        classSeriesId: input.classSeriesId,
        classTitle: input.classTitle.trim(),
        classKind: input.classKind,
        scheduleLabel: input.scheduleLabel,
        dateLabel: input.dateLabel,
        groupCode: input.groupCode.trim(),
        proposedBy: user.id,
        proposerName: user.name?.trim() || 'Starosta',
        currentRoom: input.currentRoom.trim(),
        proposedRoom,
        proposedRoomSeats: input.proposedRoomSeats ?? null,
        reason,
        status: 'pending',
        createdAt: now().toISOString(),
        decidedBy: null,
        decidedAt: null,
      };
      proposals = [created, ...store()];
      return { ok: true, item: cloneProposal(created) };
    },

    accept(user, id) {
      return decide(user, id, 'accepted');
    },

    reject(user, id) {
      return decide(user, id, 'rejected');
    },

    decide,
  };
}

export const roomProposalsService = createRoomProposalsMock();
