import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

import {
  countPendingProposals,
  proposalToChangeNotice,
  proposalToSubmitChangeInput,
} from '@/data/room-proposals';
import { changeNoticesService } from '@/services/change-notices';
import {
  type CreateRoomProposalInput,
  type RoomProposal,
  type RoomProposalCreateResult,
  type RoomProposalDecideResult,
  type RoomProposalDecision,
  roomProposalsService,
} from '@/services/room-proposals';
import { usePlanRepository } from '@/state/plan-repository';
import { useSession } from '@/state/session';

export type RoomProposalsStatus = 'loading' | 'ready' | 'error';

interface RoomProposalsValue {
  items: RoomProposal[];
  pendingCount: number;
  status: RoomProposalsStatus;
  busyIds: string[];
  actionError: string | null;
  accept: (id: string) => Promise<RoomProposalDecideResult>;
  reject: (id: string) => Promise<RoomProposalDecideResult>;
  decide: (id: string, decision: RoomProposalDecision) => Promise<RoomProposalDecideResult>;
  create: (input: CreateRoomProposalInput) => Promise<RoomProposalCreateResult>;
  clearActionError: () => void;
  reload: () => void;
}

/** Room proposals loaded for one user; a result for any other user is never shown. */
interface LoadedProposals {
  userId: string;
  items: RoomProposal[];
  failed: boolean;
}

const RoomProposalsContext = createContext<RoomProposalsValue | null>(null);

/** Room change proposals of the signed-in user, shared by the lecturer plan, tab badge, proposals screen, and starosta form. */
export function RoomProposalsProvider({ children }: { children: ReactNode }) {
  const { user } = useSession();
  const { applyChange } = usePlanRepository();
  const userId = user?.id ?? null;
  const role = user?.role ?? null;
  const userName = user?.name;
  const userGroups = user?.groups;
  const [loaded, setLoaded] = useState<LoadedProposals | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [busyIds, setBusyIds] = useState<string[]>([]);
  const [actionErrorState, setActionErrorState] = useState<{ userId: string; message: string } | null>(null);
  const inFlightRef = useRef<Set<string>>(new Set());
  const submittedNoticeIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (!userId || !role) {
      return;
    }
    let active = true;
    roomProposalsService
      .list({ id: userId, role, name: userName, groups: userGroups })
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
  }, [userId, role, userName, userGroups, attempt]);

  const current = loaded && userId && loaded.userId === userId ? loaded : null;
  const items = useMemo(() => current?.items ?? [], [current]);
  const status: RoomProposalsStatus = !userId ? 'ready' : !current ? 'loading' : current.failed ? 'error' : 'ready';
  const actionError =
    actionErrorState && userId && actionErrorState.userId === userId ? actionErrorState.message : null;

  const applyUpdatedItem = useCallback(
    (updated: RoomProposal) => {
      setLoaded((prev) =>
        prev && prev.userId === userId
          ? { ...prev, items: prev.items.map((item) => (item.id === updated.id ? updated : item)) }
          : prev,
      );
    },
    [userId],
  );

  const decide = useCallback(
    async (id: string, decision: RoomProposalDecision): Promise<RoomProposalDecideResult> => {
      if (!userId || !role) {
        return { ok: false, error: 'not-allowed' };
      }
      if (inFlightRef.current.has(id)) {
        return { ok: false, error: 'unavailable' };
      }

      const target = items.find((item) => item.id === id);
      if (!target) {
        return { ok: false, error: 'not-found' };
      }
      if (target.status !== 'pending') {
        return { ok: false, error: 'already-decided' };
      }

      inFlightRef.current.add(id);
      setBusyIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
      setActionErrorState(null);

      try {
        if (decision === 'accepted' && !submittedNoticeIdsRef.current.has(id)) {
          const submitResult = await changeNoticesService.submit(proposalToSubmitChangeInput(target));
          if (!submitResult.ok) {
            setActionErrorState({
              userId,
              message: 'Nie udało się zapisać zmiany sali w planie. Spróbuj ponownie.',
            });
            return { ok: false, error: 'unavailable' };
          }
          submittedNoticeIdsRef.current.add(id);
        }

        const actor = { id: userId, role, name: userName, groups: userGroups };
        const result =
          decision === 'accepted'
            ? await roomProposalsService.accept(actor, id)
            : await roomProposalsService.reject(actor, id);

        if (!result.ok) {
          setActionErrorState({
            userId,
            message: 'Nie udało się zapisać decyzji. Spróbuj ponownie.',
          });
          return result;
        }

        submittedNoticeIdsRef.current.delete(id);
        applyUpdatedItem(result.item);

        if (decision === 'accepted') {
          const notice = proposalToChangeNotice(result.item);
          if (notice) {
            applyChange(notice);
          }
        }

        return result;
      } catch {
        setActionErrorState({
          userId,
          message: 'Nie udało się zapisać decyzji. Spróbuj ponownie.',
        });
        return { ok: false, error: 'unavailable' };
      } finally {
        inFlightRef.current.delete(id);
        setBusyIds((prev) => prev.filter((itemId) => itemId !== id));
      }
    },
    [userId, role, userName, userGroups, items, applyUpdatedItem, applyChange],
  );

  const create = useCallback(
    async (input: CreateRoomProposalInput): Promise<RoomProposalCreateResult> => {
      if (!userId || !role) {
        return { ok: false, error: 'not-allowed' };
      }
      try {
        const result = await roomProposalsService.create(
          { id: userId, role, name: userName, groups: userGroups },
          input,
        );
        if (result.ok) {
          setLoaded((prev) =>
            prev && prev.userId === userId
              ? { ...prev, items: [result.item, ...prev.items] }
              : { userId, items: [result.item], failed: false },
          );
        }
        return result;
      } catch {
        return { ok: false, error: 'unavailable' };
      }
    },
    [userId, role, userName, userGroups],
  );

  const value = useMemo<RoomProposalsValue>(
    () => ({
      items,
      pendingCount: countPendingProposals(items),
      status,
      busyIds,
      actionError,
      accept: (id) => decide(id, 'accepted'),
      reject: (id) => decide(id, 'rejected'),
      decide,
      create,
      clearActionError: () => setActionErrorState(null),
      reload: () => {
        setActionErrorState(null);
        setLoaded(null);
        setAttempt((n) => n + 1);
      },
    }),
    [items, status, busyIds, actionError, decide, create],
  );

  return <RoomProposalsContext.Provider value={value}>{children}</RoomProposalsContext.Provider>;
}

export function useRoomProposals(): RoomProposalsValue {
  const value = useContext(RoomProposalsContext);
  if (!value) {
    throw new Error('useRoomProposals must be used inside RoomProposalsProvider');
  }
  return value;
}
