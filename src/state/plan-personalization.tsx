import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

import { ClassKindLabels } from '@/constants/theme';
import { type FieldFilters, tabLabel } from '@/data/field-plan';
import {
  EMPTY_PERSONALIZATION,
  parsePersonalizationStore,
  type PersonalizationStore,
  PERSONALIZATION_STORAGE_KEY,
  saveTab,
  type SavedTab,
  serializePersonalizationStore,
  setTabAutoAdd,
  toggleAddedClass,
  type UserPlanPersonalization,
} from '@/data/plan-personalization';
import { loadStoredValue, saveStoredValue } from '@/services/preferences-storage';
import { useSession } from '@/state/session';

interface PlanPersonalizationValue {
  addedClassIds: string[];
  tabs: SavedTab[];
  toggleAdded: (classId: string) => void;
  saveTab: (filters: FieldFilters, autoAdd: boolean) => void;
  setTabAutoAdd: (tabId: string, autoAdd: boolean) => void;
  /** Removes the signed-in user's tabs and added classes (used when the account is deleted). */
  clearForCurrentUser: () => Promise<void>;
}

const PlanPersonalizationContext = createContext<PlanPersonalizationValue | null>(null);

/**
 * Saved plan tabs and classes added from the plan browser, kept on the device for each user.
 * The official plan in `ScheduleProvider` is never changed.
 */
export function PlanPersonalizationProvider({ children }: { children: ReactNode }) {
  const { user } = useSession();
  const userId = user?.id ?? null;
  const [store, setStore] = useState<PersonalizationStore>({});
  const latest = useRef<PersonalizationStore>({});
  const changedBeforeLoad = useRef(false);

  useEffect(() => {
    let active = true;
    loadStoredValue(PERSONALIZATION_STORAGE_KEY).then((raw) => {
      if (active && !changedBeforeLoad.current) {
        const loaded = parsePersonalizationStore(raw);
        latest.current = loaded;
        setStore(loaded);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const write = useCallback((next: PersonalizationStore) => {
    changedBeforeLoad.current = true;
    latest.current = next;
    setStore(next);
    void saveStoredValue(PERSONALIZATION_STORAGE_KEY, serializePersonalizationStore(next));
  }, []);

  const update = useCallback(
    (change: (current: UserPlanPersonalization) => UserPlanPersonalization) => {
      if (!userId) {
        return;
      }
      const current = latest.current[userId] ?? EMPTY_PERSONALIZATION;
      const next = change(current);
      if (next !== current) {
        write({ ...latest.current, [userId]: next });
      }
    },
    [userId, write],
  );

  const mine = (userId ? store[userId] : undefined) ?? EMPTY_PERSONALIZATION;

  const value = useMemo<PlanPersonalizationValue>(
    () => ({
      addedClassIds: mine.addedClassIds,
      tabs: mine.tabs,
      toggleAdded: (classId) => update((current) => toggleAddedClass(current, classId)),
      saveTab: (filters, autoAdd) =>
        update((current) => saveTab(current, filters, autoAdd, tabLabel(filters, ClassKindLabels))),
      setTabAutoAdd: (tabId, autoAdd) => update((current) => setTabAutoAdd(current, tabId, autoAdd)),
      clearForCurrentUser: async () => {
        if (!userId) {
          return;
        }
        write(Object.fromEntries(Object.entries(latest.current).filter(([id]) => id !== userId)));
      },
    }),
    [mine, update, userId, write],
  );

  return <PlanPersonalizationContext.Provider value={value}>{children}</PlanPersonalizationContext.Provider>;
}

export function usePlanPersonalization(): PlanPersonalizationValue {
  const value = useContext(PlanPersonalizationContext);
  if (!value) {
    throw new Error('usePlanPersonalization must be used inside PlanPersonalizationProvider');
  }
  return value;
}
