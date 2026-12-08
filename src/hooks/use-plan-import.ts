import * as DocumentPicker from 'expo-document-picker';
import { useCallback, useEffect, useRef, useState } from 'react';

import { formatFileSize, type SupportedPlanFormat, validatePlanFile } from '@/data/import-file';
import {
  adaptBackendImportReport,
  type BackendImportReport,
  getPlanImportErrorCopy,
} from '@/data/import-report';
import {
  type PlanImportError,
  type PlanImportFileAsset,
  type PlanImportProgress,
  type PlanImportResult,
  type PlanImportService,
  planImportService,
  resolveConfiguredCohortId,
} from '@/services/plan-import';
import { useSession } from '@/state/session';

export type PlanImportPhase = 'pick' | 'ready' | 'invalid-file' | 'uploading' | 'report' | 'error';

export interface PickedPlanFile {
  asset: PlanImportFileAsset;
  name: string;
  sizeLabel: string;
  kind: SupportedPlanFormat | 'unsupported';
  extension: string;
  valid: boolean;
  validationError?: string;
}

export interface PlanImportSnapshot {
  phase: PlanImportPhase;
  file: PickedPlanFile | null;
  progress: PlanImportProgress | null;
  report: BackendImportReport | null;
  error: PlanImportError | null;
}

export interface PlanImportControllerDeps {
  service: PlanImportService;
  pickDocument: () => Promise<PlanImportFileAsset | null>;
  getToken: () => string | null;
  getIsOffline?: () => boolean;
  onUnauthorized: (expectedToken?: string) => Promise<void> | void;
  onSnapshot: (snapshot: PlanImportSnapshot) => void;
}

export interface PlanImportController {
  pickFile: () => Promise<void>;
  selectFile: (asset: PlanImportFileAsset) => void;
  submit: () => Promise<void>;
  retry: () => Promise<void>;
  reset: () => void;
  getSnapshot: () => PlanImportSnapshot;
  dispose: () => void;
}

export const INITIAL_PLAN_IMPORT_SNAPSHOT: PlanImportSnapshot = {
  phase: 'pick',
  file: null,
  progress: null,
  report: null,
  error: null,
};

function cloneAsset(asset: PlanImportFileAsset): PlanImportFileAsset {
  return {
    name: asset.name,
    uri: asset.uri,
    mimeType: asset.mimeType,
    size: asset.size,
    file: asset.file,
  };
}

/** Coordinates file selection, upload progress, cancellation, retry, and 401 handling for admin plan import. */
export function createPlanImportController(deps: PlanImportControllerDeps): PlanImportController {
  let state: PlanImportSnapshot = { ...INITIAL_PLAN_IMPORT_SNAPSHOT };
  let disposed = false;
  let runId = 0;
  let pickSeq = 0;
  let inFlightUpload = false;
  let activeAbortController: AbortController | null = null;

  const getSnapshot = (): PlanImportSnapshot => state;

  const emit = (next: PlanImportSnapshot) => {
    state = next;
    if (!disposed) {
      deps.onSnapshot(next);
    }
  };

  const cancelActiveUpload = () => {
    runId += 1;
    inFlightUpload = false;
    const controller = activeAbortController;
    activeAbortController = null;
    if (controller) {
      try {
        controller.abort();
      } catch {
        // Ignore abort errors during cleanup or file switch.
      }
    }
  };

  const selectFile = (asset: PlanImportFileAsset) => {
    if (disposed) {
      return;
    }
    cancelActiveUpload();
    pickSeq += 1;

    const retainedAsset = cloneAsset(asset);
    const validation = validatePlanFile(retainedAsset.name, retainedAsset.size);
    const pickedFile: PickedPlanFile = {
      asset: retainedAsset,
      name: retainedAsset.name,
      sizeLabel: formatFileSize(retainedAsset.size),
      kind: validation.kind,
      extension: validation.extension,
      valid: validation.valid,
      validationError: validation.error,
    };

    emit({
      phase: validation.valid ? 'ready' : 'invalid-file',
      file: pickedFile,
      progress: null,
      report: null,
      error: null,
    });
  };

  const pickFile = async () => {
    if (disposed) {
      return;
    }
    const myPickSeq = ++pickSeq;
    let asset: PlanImportFileAsset | null = null;
    try {
      asset = await deps.pickDocument();
    } catch {
      return;
    }

    if (disposed || pickSeq !== myPickSeq || !asset) {
      return;
    }

    selectFile(asset);
  };

  const submit = async () => {
    if (disposed || inFlightUpload || deps.getIsOffline?.() || !state.file || !state.file.valid) {
      return;
    }

    const myRunId = ++runId;
    const currentFile = state.file;
    inFlightUpload = true;
    const abortController = new AbortController();
    activeAbortController = abortController;
    const requestToken = deps.getToken() ?? '';

    emit({
      phase: 'uploading',
      file: currentFile,
      progress: null,
      report: null,
      error: null,
    });

    let result: PlanImportResult;
    try {
      result = await deps.service.importPlanXlsx({
        file: currentFile.asset,
        token: requestToken,
        signal: abortController.signal,
        onProgress: (progress) => {
          if (disposed || runId !== myRunId) {
            return;
          }
          emit({
            phase: 'uploading',
            file: currentFile,
            progress,
            report: null,
            error: null,
          });
        },
      });
    } catch {
      result = { ok: false, error: 'network-error' };
    }

    if (disposed || runId !== myRunId) {
      return;
    }

    inFlightUpload = false;
    activeAbortController = null;

    if (result.ok) {
      emit({
        phase: 'report',
        file: currentFile,
        progress: null,
        report: adaptBackendImportReport(result.data),
        error: null,
      });
      return;
    }

    emit({
      phase: 'error',
      file: currentFile,
      progress: null,
      report: null,
      error: result.error,
    });

    if (result.error === 'unauthorized') {
      void Promise.resolve(deps.onUnauthorized(requestToken || undefined)).catch(() => {});
    }
  };

  const retry = async () => {
    if (deps.getIsOffline?.() || state.phase !== 'error' || state.error === null) {
      return;
    }
    if (!getPlanImportErrorCopy(state.error).retryable) {
      return;
    }
    await submit();
  };

  const reset = () => {
    if (disposed) {
      return;
    }
    cancelActiveUpload();
    pickSeq += 1;
    emit({ ...INITIAL_PLAN_IMPORT_SNAPSHOT });
  };

  const dispose = () => {
    disposed = true;
    cancelActiveUpload();
    pickSeq += 1;
  };

  return {
    pickFile,
    selectFile,
    submit,
    retry,
    reset,
    getSnapshot,
    dispose,
  };
}

/** Opens the system document picker and normalizes the chosen asset for upload. */
export async function pickPlanDocumentAsset(): Promise<PlanImportFileAsset | null> {
  const result = await DocumentPicker.getDocumentAsync({
    copyToCacheDirectory: true,
    multiple: false,
  });
  if (result.canceled || result.assets.length === 0) {
    return null;
  }
  const asset = result.assets[0];
  return {
    name: asset.name,
    uri: asset.uri,
    mimeType: asset.mimeType,
    size: asset.size,
    file: asset.file,
  };
}

/** React hook binding the admin plan import screen to `planImportService` and `useSession()`. */
export function usePlanImport(options?: { isOffline?: boolean }) {
  const { token, handleUnauthorized } = useSession();
  const [snapshot, setSnapshot] = useState<PlanImportSnapshot>(INITIAL_PLAN_IMPORT_SNAPSHOT);
  const isOffline = Boolean(options?.isOffline);
  const targetCohortId = resolveConfiguredCohortId();

  const controllerRef = useRef<PlanImportController | null>(null);
  const tokenRef = useRef<string | null>(token);
  const isOfflineRef = useRef<boolean>(isOffline);
  const handleUnauthorizedRef = useRef(handleUnauthorized);

  useEffect(() => {
    tokenRef.current = token;
    isOfflineRef.current = isOffline;
    handleUnauthorizedRef.current = handleUnauthorized;
  }, [token, isOffline, handleUnauthorized]);

  useEffect(() => {
    const controller = createPlanImportController({
      service: planImportService,
      pickDocument: pickPlanDocumentAsset,
      getToken: () => tokenRef.current,
      getIsOffline: () => isOfflineRef.current,
      onUnauthorized: (expectedToken) => handleUnauthorizedRef.current(expectedToken),
      onSnapshot: setSnapshot,
    });
    controllerRef.current = controller;
    return () => {
      controller.dispose();
      controllerRef.current = null;
    };
  }, []);

  const pickFile = useCallback(async () => {
    await controllerRef.current?.pickFile();
  }, []);

  const submit = useCallback(async () => {
    await controllerRef.current?.submit();
  }, []);

  const retry = useCallback(async () => {
    await controllerRef.current?.retry();
  }, []);

  const reset = useCallback(() => {
    controllerRef.current?.reset();
  }, []);

  return {
    ...snapshot,
    targetCohortId,
    pickFile,
    submit,
    retry,
    reset,
  };
}
