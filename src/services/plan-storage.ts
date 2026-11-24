/**
 * Plan Storage Service (Sprint 1 / SCRUM-39 / Step 4).
 *
 * Handles file registration, unique ID assignment, semester metadata,
 * standardized output persistence, and active plan state.
 *
 * Stores:
 *   - StoredPlanRecord (id, semester, uploadDate, uploader, file sizes, names)
 *   - StructuredPlan (the standardized parsed JSON tree from Step 1.5)
 *   - Converted binary/base64 buffer
 */

import { StoredPlanRecord } from '@/data/import-file';
import { StructuredPlan } from '@/data/plan-parser';

export interface PlanStorageEntry {
  record: StoredPlanRecord;
  structuredPlan?: StructuredPlan;
  rawBytes?: Uint8Array | ArrayBuffer | string;
  isActive: boolean;
  savedAt: string;
}

export interface PlanStorageService {
  /** Saves a plan record along with its parsed JSON structure and optional standardized file bytes. */
  savePlan(params: {
    record: StoredPlanRecord;
    structuredPlan?: StructuredPlan;
    rawBytes?: Uint8Array | ArrayBuffer | string;
    activate?: boolean;
  }): PlanStorageEntry;

  /** Retrieves stored plan metadata by ID. */
  getPlanRecord(id: string): StoredPlanRecord | null;

  /** Retrieves the structured parsed JSON tree of a plan by ID. */
  getStructuredPlan(id: string): StructuredPlan | null;

  /** Retrieves the currently active plan entry. */
  getActivePlan(): PlanStorageEntry | null;

  /** Sets a stored plan as active. */
  setActivePlan(id: string): boolean;

  /** Lists all registered plans (newest first). */
  listPlans(): StoredPlanRecord[];

  /** Clears the plan storage (primarily for testing). */
  clear(): void;

  /**
   * Persists plan file bytes and structured JSON tree to device storage
   * (e.g. FileSystem.documentDirectory on native devices).
   */
  persistToDisk(id: string): Promise<{ localFilePath?: string; localJsonPath?: string }>;
}

/** Converts ArrayBuffer or Uint8Array to base64 string in cross-platform JS. */
function bufferToBase64(buf: ArrayBuffer | Uint8Array): string {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let binary = '';
  const len = bytes.byteLength;
  for (let i = 0; i < len; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  if (typeof btoa === 'function') {
    return btoa(binary);
  }
  const maybeBuffer = (globalThis as Record<string, unknown>).Buffer as
    | { from: (data: string, encoding: string) => { toString: (enc: string) => string } }
    | undefined;
  if (maybeBuffer && typeof maybeBuffer.from === 'function') {
    return maybeBuffer.from(binary, 'binary').toString('base64');
  }
  return '';
}

interface ExpoLegacyFileSystem {
  documentDirectory?: string | null;
  makeDirectoryAsync?: (dir: string, options?: { intermediates?: boolean }) => Promise<void>;
  writeAsStringAsync?: (
    fileUri: string,
    contents: string,
    options?: { encoding?: string }
  ) => Promise<void>;
  getInfoAsync?: (fileUri: string) => Promise<{ exists: boolean; size?: number; uri: string }>;
  EncodingType?: {
    Base64: string;
    UTF8: string;
  };
}

function getFileSystem(): ExpoLegacyFileSystem | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('expo-file-system/legacy');
  } catch {
    return null;
  }
}

/** Writes a plan's raw bytes and structured JSON to disk (native Expo FileSystem). */
export async function persistPlanFilesToDisk(
  entry: PlanStorageEntry
): Promise<{ localFilePath?: string; localJsonPath?: string }> {
  try {
    const FileSystem = getFileSystem();
    if (!FileSystem?.documentDirectory || !FileSystem.makeDirectoryAsync || !FileSystem.writeAsStringAsync) {
      return {};
    }

    const dir = `${FileSystem.documentDirectory}plans/${entry.record.id}/`;
    await FileSystem.makeDirectoryAsync(dir, { intermediates: true });

    let localFilePath: string | undefined;
    if (entry.rawBytes) {
      const filePath = `${dir}${entry.record.standardizedName}`;
      let b64 = '';
      if (typeof entry.rawBytes === 'string') {
        b64 = entry.rawBytes;
      } else {
        b64 = bufferToBase64(entry.rawBytes);
      }

      if (b64) {
        await FileSystem.writeAsStringAsync(filePath, b64, {
          encoding: FileSystem.EncodingType?.Base64 || 'base64',
        });
        localFilePath = filePath;
      }
    }

    let localJsonPath: string | undefined;
    if (entry.structuredPlan) {
      const jsonPath = `${dir}plan.json`;
      await FileSystem.writeAsStringAsync(jsonPath, JSON.stringify(entry.structuredPlan, null, 2), {
        encoding: FileSystem.EncodingType?.UTF8 || 'utf8',
      });
      localJsonPath = jsonPath;
    }

    entry.record.localFilePath = localFilePath;
    entry.record.localJsonPath = localJsonPath;

    return { localFilePath, localJsonPath };
  } catch (err) {
    console.warn('[TheGoodPlanner] Błąd podczas fizycznego zapisu na dysku:', err);
    return {};
  }
}

/**
 * Checks whether the plan is stored in memory and physically created on disk.
 * Useful for verifying persistence upon user action ("Zastąp i zapisz").
 */
export async function checkPlanPersistence(
  id: string,
  storage: PlanStorageService = planStorageService
): Promise<{
  id: string;
  inMemory: boolean;
  isActive: boolean;
  standardizedName?: string;
  diskFileCreated: boolean;
  diskJsonCreated: boolean;
  localFilePath?: string;
  localJsonPath?: string;
  fileSizeBytes?: number;
}> {
  const record = storage.getPlanRecord(id);
  const active = storage.getActivePlan();
  const isActive = active?.record.id === id;

  if (!record) {
    return {
      id,
      inMemory: false,
      isActive: false,
      diskFileCreated: false,
      diskJsonCreated: false,
    };
  }

  let diskFileCreated = false;
  let diskJsonCreated = false;
  let fileSizeBytes = record.sizeBytes;

  const FileSystem = getFileSystem();
  if (FileSystem?.getInfoAsync) {
    try {
      if (record.localFilePath) {
        const fileInfo = await FileSystem.getInfoAsync(record.localFilePath);
        diskFileCreated = Boolean(fileInfo?.exists);
        if (fileInfo?.size !== undefined) {
          fileSizeBytes = fileInfo.size;
        }
      }
      if (record.localJsonPath) {
        const jsonInfo = await FileSystem.getInfoAsync(record.localJsonPath);
        diskJsonCreated = Boolean(jsonInfo?.exists);
      }
    } catch {
      // ignore
    }
  }

  // If local paths weren't generated yet, attempt persistence now
  if (!record.localFilePath && FileSystem?.documentDirectory) {
    await storage.persistToDisk(id);
    const updated = storage.getPlanRecord(id);
    if (updated?.localFilePath && FileSystem.getInfoAsync) {
      try {
        const fileInfo = await FileSystem.getInfoAsync(updated.localFilePath);
        diskFileCreated = Boolean(fileInfo?.exists);
        if (fileInfo?.size !== undefined) {
          fileSizeBytes = fileInfo.size;
        }
        if (updated.localJsonPath) {
          const jsonInfo = await FileSystem.getInfoAsync(updated.localJsonPath);
          diskJsonCreated = Boolean(jsonInfo?.exists);
        }
      } catch {
        // ignore
      }
    }
  }

  return {
    id,
    inMemory: true,
    isActive,
    standardizedName: record.standardizedName,
    diskFileCreated,
    diskJsonCreated,
    localFilePath: record.localFilePath,
    localJsonPath: record.localJsonPath,
    fileSizeBytes,
  };
}

/** In-memory storage implementation for mobile & web. Swappable with SQLite/AsyncStorage in Phase 1. */
export function createPlanStorage(): PlanStorageService {
  const store = new Map<string, PlanStorageEntry>();
  let activePlanId: string | null = null;

  return {
    savePlan({ record, structuredPlan, rawBytes, activate = false }) {
      const entry: PlanStorageEntry = {
        record: { ...record },
        structuredPlan: structuredPlan ? JSON.parse(JSON.stringify(structuredPlan)) : undefined,
        rawBytes,
        isActive: activate,
        savedAt: new Date().toISOString(),
      };

      store.set(record.id, entry);

      if (activate || !activePlanId) {
        // Demote previous active
        if (activePlanId && activePlanId !== record.id) {
          const prev = store.get(activePlanId);
          if (prev) prev.isActive = false;
        }
        entry.isActive = true;
        activePlanId = record.id;
      }

      return entry;
    },

    async persistToDisk(id: string) {
      const entry = store.get(id);
      if (!entry) return {};
      return persistPlanFilesToDisk(entry);
    },

    getPlanRecord(id: string) {
      const entry = store.get(id);
      return entry ? { ...entry.record } : null;
    },

    getStructuredPlan(id: string) {
      const entry = store.get(id);
      return entry?.structuredPlan ? JSON.parse(JSON.stringify(entry.structuredPlan)) : null;
    },

    getActivePlan() {
      if (!activePlanId) return null;
      const entry = store.get(activePlanId);
      return entry ? { ...entry } : null;
    },

    setActivePlan(id: string) {
      if (!store.has(id)) return false;

      if (activePlanId && activePlanId !== id) {
        const prev = store.get(activePlanId);
        if (prev) prev.isActive = false;
      }

      const next = store.get(id)!;
      next.isActive = true;
      activePlanId = id;
      return true;
    },

    listPlans() {
      return Array.from(store.values())
        .sort((a, b) => new Date(b.record.uploadDate).getTime() - new Date(a.record.uploadDate).getTime())
        .map((e) => ({ ...e.record }));
    },

    clear() {
      store.clear();
      activePlanId = null;
    },
  };
}

/** Shared singleton plan storage instance. */
export const planStorageService = createPlanStorage();