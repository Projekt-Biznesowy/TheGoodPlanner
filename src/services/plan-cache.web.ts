import {
  type CachedPlanEnvelope,
  parseCachedPlan,
  type PlanCacheUserOrKey,
  planCacheWebKey,
  resolvePlanCacheUserKey,
  type SaveCachedPlanInput,
  serializeCachedPlan,
} from '@/services/plan-cache-parse';

function getLocalStorage(): Storage | null {
  try {
    if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis && globalThis.localStorage != null) {
      return globalThis.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

/** Reads the cached plan for the user from browser localStorage (safe on SSR). */
export async function loadCachedPlan(userOrKey: PlanCacheUserOrKey): Promise<CachedPlanEnvelope | null> {
  const userKey = resolvePlanCacheUserKey(userOrKey);
  if (!userKey) {
    return null;
  }
  const storage = getLocalStorage();
  if (!storage) {
    return null;
  }
  try {
    return parseCachedPlan(storage.getItem(planCacheWebKey(userKey)), userKey);
  } catch {
    return null;
  }
}

/** Replaces the user's cached plan in browser localStorage (safe on SSR). */
export async function saveCachedPlan(input: SaveCachedPlanInput): Promise<void> {
  const serialized = serializeCachedPlan(input);
  if (!serialized) {
    return;
  }
  const storage = getLocalStorage();
  if (!storage) {
    return;
  }
  try {
    storage.setItem(planCacheWebKey(input.userKey), serialized);
  } catch {
    // Ignore storage quota or privacy mode errors on web.
  }
}

/** Removes only the specified user's cached plan from browser localStorage (safe on SSR). */
export async function clearCachedPlan(userOrKey: PlanCacheUserOrKey): Promise<void> {
  const userKey = resolvePlanCacheUserKey(userOrKey);
  if (!userKey) {
    return;
  }
  const storage = getLocalStorage();
  if (!storage) {
    return;
  }
  try {
    storage.removeItem(planCacheWebKey(userKey));
  } catch {
    // Ignore storage access errors on web.
  }
}
