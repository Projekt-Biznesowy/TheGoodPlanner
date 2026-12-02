import { useEffect, useState } from 'react';

import type { PlanSyncStatus } from '@/data/day-plan';
import { useNetworkStatus } from '@/hooks/use-network-status';
import { planSyncService } from '@/services/plan-sync';

interface SyncState {
  sync: PlanSyncStatus;
  /** When the plan on the device was saved; null before the first download. */
  savedAt: string | null;
}

/** Refreshes the plan when the screen opens and on "Spróbuj ponownie" (SCRUM-60). */
export function usePlanSync() {
  const { isOffline } = useNetworkStatus();
  const [state, setState] = useState<SyncState>({ sync: 'loading', savedAt: null });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    planSyncService
      .refresh()
      .then((result) => {
        if (active) {
          setState((current) => ({ sync: result.ok ? 'ok' : 'failed', savedAt: result.savedAt ?? current.savedAt }));
        }
      })
      .catch(() => {
        if (active) {
          setState((current) => ({ ...current, sync: 'failed' }));
        }
      });
    return () => {
      active = false;
    };
  }, [attempt]);

  /** A second tap while the plan is being read does nothing. */
  const retry = () => {
    if (state.sync === 'loading') {
      return;
    }
    setState((current) => ({ ...current, sync: 'loading' }));
    setAttempt((current) => current + 1);
  };

  return { ...state, isOffline, retry };
}
