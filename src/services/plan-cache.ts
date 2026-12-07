import { Directory, File, Paths } from 'expo-file-system';

import {
  type CachedPlanEnvelope,
  parseCachedPlan,
  PLAN_CACHE_DIR_NAME,
  planCacheFileName,
  type PlanCacheUserOrKey,
  resolvePlanCacheUserKey,
  type SaveCachedPlanInput,
  serializeCachedPlan,
} from '@/services/plan-cache-parse';

function getCacheDirectory(): Directory {
  return new Directory(Paths.document, PLAN_CACHE_DIR_NAME);
}

/** Reads the cached plan for the user from device document storage; returns null if missing, malformed, or outdated. */
export async function loadCachedPlan(userOrKey: PlanCacheUserOrKey): Promise<CachedPlanEnvelope | null> {
  const userKey = resolvePlanCacheUserKey(userOrKey);
  if (!userKey) {
    return null;
  }
  try {
    const file = new File(getCacheDirectory(), planCacheFileName(userKey));
    if (!file.exists) {
      return null;
    }
    const raw = await file.text();
    return parseCachedPlan(raw, userKey);
  } catch {
    return null;
  }
}

/** Atomically replaces the user's cached plan in device document storage via a temporary file and move-overwrite. */
export async function saveCachedPlan(input: SaveCachedPlanInput): Promise<void> {
  const serialized = serializeCachedPlan(input);
  if (!serialized) {
    return;
  }
  try {
    const dir = getCacheDirectory();
    if (!dir.exists) {
      dir.create({ intermediates: true, idempotent: true });
    }
    const fileName = planCacheFileName(input.userKey);
    const target = new File(dir, fileName);
    const temp = new File(dir, `${fileName}.tmp`);
    try {
      temp.create({ intermediates: true, overwrite: true });
      await temp.write(serialized);
      await temp.move(target, { overwrite: true });
    } catch {
      try {
        if (temp.exists) {
          temp.delete();
        }
      } catch {
        // Ignore cleanup errors on failed temp write.
      }
    }
  } catch {
    // Ignore storage errors so the screen keeps working from memory.
  }
}

/** Removes only the specified user's cached plan from device document storage. */
export async function clearCachedPlan(userOrKey: PlanCacheUserOrKey): Promise<void> {
  const userKey = resolvePlanCacheUserKey(userOrKey);
  if (!userKey) {
    return;
  }
  try {
    const dir = getCacheDirectory();
    const fileName = planCacheFileName(userKey);
    const target = new File(dir, fileName);
    if (target.exists) {
      target.delete();
    }
    const temp = new File(dir, `${fileName}.tmp`);
    if (temp.exists) {
      temp.delete();
    }
  } catch {
    // Ignore storage access errors when clearing cache.
  }
}
