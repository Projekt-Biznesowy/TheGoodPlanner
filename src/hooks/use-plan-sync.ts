import { useEffect, useState } from 'react';

import { type PlanSyncStatus, shownSync } from '@/data/day-plan';
import { useNetworkStatus } from '@/hooks/use-network-status';
import { planSyncService } from '@/services/plan-sync';

interface SyncState {
  sync: PlanSyncStatus;
  /** When the plan on the device was saved; null before the first download. */
  savedAt: string | null;
  /** The running refresh is a "Spróbuj ponownie" after a failure. */
  retrying: boolean;
  /** The last answer came from the offline time, not from the server. */
  fromOffline: boolean;
}

/**
 * Refreshes the plan when the screen opens, when the network comes back and on "Spróbuj ponownie" (SCRUM-60).
 * Without a network nothing is asked: the refresh fails at once and the stored plan, if any, stays.
 */
export function usePlanSync() {
  const { isOffline } = useNetworkStatus();
  const [state, setState] = useState<SyncState>({ sync: 'loading', savedAt: null, retrying: false, fromOffline: false });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    const refresh = isOffline ? Promise.resolve({ ok: false as const, savedAt: null }) : planSyncService.refresh();
    refresh
      .then((result) => {
        if (active) {
          setState((current) => ({
            sync: result.ok ? 'ok' : 'failed',
            savedAt: result.savedAt ?? current.savedAt,
            retrying: false,
            fromOffline: isOffline,
          }));
        }
      })
      .catch(() => {
        if (active) {
          setState((current) => ({ ...current, sync: 'failed', retrying: false, fromOffline: false }));
        }
      });
    return () => {
      active = false;
    };
  }, [attempt, isOffline]);

  // Back online the refresh is already running: the offline failure reads as loading, not as a server error.
  const sync = shownSync(state, isOffline);

  /** A second tap while the plan is being read does nothing. */
  const retry = () => {
    if (sync === 'loading') {
      return;
    }
    setState((current) => ({ ...current, sync: 'loading', retrying: true, fromOffline: false }));
    setAttempt((current) => current + 1);
  };

  return { sync, savedAt: state.savedAt, retrying: state.retrying, isOffline, retry };
}
