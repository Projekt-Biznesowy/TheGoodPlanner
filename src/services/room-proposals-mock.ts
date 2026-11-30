import { buildMockRoomProposals } from '@/data/mock-room-proposals';
import { decideProposal } from '@/data/room-proposals';
import type {
  RoomProposal,
  RoomProposalsService,
  RoomProposalsUser,
} from '@/services/room-proposals-types';

interface RoomProposalsMockOptions {
  /** Simulated network delay, so screens can show their loading state. */
  delayMs?: number;
  now?: () => Date;
}

/** In-memory room-proposals service. Each user keeps their own decisions until the app restarts. */
export function createRoomProposalsMock({
  delayMs = 300,
  now = () => new Date(),
}: RoomProposalsMockOptions = {}): RoomProposalsService {
  const stores = new Map<string, RoomProposal[]>();

  const wait = () =>
    delayMs > 0 ? new Promise<void>((resolve) => setTimeout(resolve, delayMs)) : Promise.resolve();

  const listOf = (user: RoomProposalsUser): RoomProposal[] => {
    const existing = stores.get(user.id);
    if (existing) {
      return existing;
    }
    const created = buildMockRoomProposals(user.role, now());
    stores.set(user.id, created);
    return created;
  };

  return {
    async list(user) {
      await wait();
      return { ok: true, items: listOf(user).map((item) => ({ ...item })) };
    },

    async decide(user, id, decision) {
      await wait();
      const current = listOf(user);
      const target = current.find((item) => item.id === id);
      if (!target) {
        return { ok: false, error: 'not-found' };
      }
      if (target.status !== 'pending') {
        return { ok: false, error: 'already-decided' };
      }
      const next = decideProposal(current, id, decision, now());
      stores.set(user.id, next);
      const updated = next.find((item) => item.id === id);
      if (!updated) {
        return { ok: false, error: 'not-found' };
      }
      return { ok: true, item: { ...updated } };
    },
  };
}

export const roomProposalsService = createRoomProposalsMock();
