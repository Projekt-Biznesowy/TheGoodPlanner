import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

import { ClassKindLabels } from '@/constants/theme';
import { type FieldFilters, tabLabel } from '@/data/field-plan';
import {
  addedClassIds,
  EMPTY_PERSONALIZATION,
  parsePersonalizationStore,
  personalizationKey,
  type PersonalizationStore,
  PERSONALIZATION_STORAGE_KEY,
  saveTab,
  type SavedTab,
  serializePersonalizationStore,
  setTabAutoAdd,
  restoreHidden,
  toggleAddedClass,
  toggleHiddenClass,
  type UserPlanPersonalization,
  userData,
  withoutUser,
  withUser,
} from '@/data/plan-personalization';
import type { FieldClass } from '@/services/field-plan';
import { loadStoredValue, saveStoredValue } from '@/services/preferences-storage';
import { useSession } from '@/state/session';

interface PlanPersonalizationValue {
  /** Saved copies of added classes; the plan prefers the fresh field-plan data when it is loaded. */
  addedClasses: FieldClass[];
  addedClassIds: string[];
  tabs: SavedTab[];
  toggleAdded: (item: FieldClass) => void;
  saveTab: (filters: FieldFilters, autoAdd: boolean) => void;
  setTabAutoAdd: (tabId: string, autoAdd: boolean) => void;
  /** Classes the user hid with "Ukryj u mnie" (SCRUM-60). */
  hiddenClassIds: string[];
  toggleHidden: (classId: string) => void;
  restoreHidden: () => void;
  /** Removes the signed-in user's tabs and added classes (used when the account is deleted). */
  clearForCurrentUser: () => Promise<void>;
}

const PlanPersonalizationContext = createContext<PlanPersonalizationValue | null>(null);

/**
 * Saved plan tabs and classes added from the plan browser, kept on the device for each user.
 * The official plan in `PlanRepositoryProvider` is never changed.
 */
export function PlanPersonalizationProvider({ children }: { children: ReactNode }) {
  const { user } = useSession();
  const userKey = user ? personalizationKey(user) : null;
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
      if (!userKey) {
        return;
      }
      const current = userData(latest.current, userKey);
      const next = change(current);
      if (next !== current) {
        write(withUser(latest.current, userKey, next));
      }
    },
    [userKey, write],
  );

  const mine = userKey ? userData(store, userKey) : EMPTY_PERSONALIZATION;

  const value = useMemo<PlanPersonalizationValue>(
    () => ({
      addedClasses: mine.addedClasses,
      addedClassIds: addedClassIds(mine),
      tabs: mine.tabs,
      toggleAdded: (item) => update((current) => toggleAddedClass(current, item)),
      saveTab: (filters, autoAdd) =>
        update((current) => saveTab(current, filters, autoAdd, tabLabel(filters, ClassKindLabels))),
      setTabAutoAdd: (tabId, autoAdd) => update((current) => setTabAutoAdd(current, tabId, autoAdd)),
      hiddenClassIds: mine.hiddenClassIds ?? [],
      toggleHidden: (classId) => update((current) => toggleHiddenClass(current, classId)),
      restoreHidden: () => update((current) => restoreHidden(current)),
      clearForCurrentUser: async () => {
        if (userKey) {
          write(withoutUser(latest.current, userKey));
        }
      },
    }),
    [mine, update, userKey, write],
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
