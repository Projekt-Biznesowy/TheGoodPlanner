import { createContext, type ReactNode, useContext, useEffect, useMemo, useState } from 'react';

import { countPendingProposals, decideProposal } from '@/data/room-proposals';
import {
  type RoomProposal,
  type RoomProposalDecision,
  roomProposalsService,
} from '@/services/room-proposals';
import { useSession } from '@/state/session';

export type RoomProposalsStatus = 'loading' | 'ready' | 'error';

interface RoomProposalsValue {
  items: RoomProposal[];
  pendingCount: number;
  status: RoomProposalsStatus;
  decide: (id: string, decision: RoomProposalDecision) => void;
  reload: () => void;
}

/** Room proposals loaded for one user; a result for any other user is never shown. */
interface LoadedProposals {
  userId: string;
  items: RoomProposal[];
  failed: boolean;
}

const RoomProposalsContext = createContext<RoomProposalsValue | null>(null);

/** Room change proposals of the signed-in user, shared by the lecturer plan, tab badge, and proposals screen. */
export function RoomProposalsProvider({ children }: { children: ReactNode }) {
  const { user } = useSession();
  const userId = user?.id ?? null;
  const role = user?.role ?? null;
  const [loaded, setLoaded] = useState<LoadedProposals | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!userId || !role) {
      return;
    }
    let active = true;
    roomProposalsService
      .list({ id: userId, role })
      .then((result) => {
        if (active) {
          setLoaded(result.ok ? { userId, items: result.items, failed: false } : { userId, items: [], failed: true });
        }
      })
      .catch(() => {
        if (active) {
          setLoaded({ userId, items: [], failed: true });
        }
      });
    return () => {
      active = false;
    };
  }, [userId, role, attempt]);

  const current = loaded && userId && loaded.userId === userId ? loaded : null;
  const items = useMemo(() => current?.items ?? [], [current]);
  const status: RoomProposalsStatus = !userId ? 'ready' : !current ? 'loading' : current.failed ? 'error' : 'ready';

  const value = useMemo<RoomProposalsValue>(() => {
    const updateItems = (change: (list: RoomProposal[]) => RoomProposal[]) =>
      setLoaded((prev) => (prev && prev.userId === userId ? { ...prev, items: change(prev.items) } : prev));

    return {
      items,
      pendingCount: countPendingProposals(items),
      status,
      decide: (id, decision) => {
        if (!userId || !role) {
          return;
        }
        updateItems((list) => decideProposal(list, id, decision, new Date()));
        void roomProposalsService.decide({ id: userId, role }, id, decision).catch(() => {});
      },
      reload: () => {
        setLoaded(null);
        setAttempt((n) => n + 1);
      },
    };
  }, [items, status, userId, role]);

  return <RoomProposalsContext.Provider value={value}>{children}</RoomProposalsContext.Provider>;
}

export function useRoomProposals(): RoomProposalsValue {
  const value = useContext(RoomProposalsContext);
  if (!value) {
    throw new Error('useRoomProposals must be used inside RoomProposalsProvider');
  }
  return value;
}
