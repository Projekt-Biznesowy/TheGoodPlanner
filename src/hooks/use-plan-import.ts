import * as DocumentPicker from 'expo-document-picker';
import { useCallback, useEffect, useRef, useState } from 'react';

import {
  formatFileSize,
  isPdfFileName,
  MAX_PLAN_FILE_SIZE_BYTES,
  type SupportedPlanFormat,
  validatePlanFile,
} from '@/data/import-file';
import {
  adaptBackendImportReport,
  type BackendImportReport,
  getPlanImportErrorCopy,
} from '@/data/import-report';
import {
  derivePdfSelectionStatus,
  getPdfPickerOptions,
  mergePdfSelection,
  pdfLayoutForFormat,
  type PlanImportFormat,
  removePdfSelectionAt,
} from '@/data/import-source';
import {
  type PlanImportError,
  type PlanImportFileAsset,
  type PlanImportProgress,
  type PlanImportResult,
  type PlanImportService,
  type PdfImportLayout,
  planImportService,
  resolveConfiguredCohortId,
} from '@/services/plan-import';
import { useSession } from '@/state/session';

export type PlanImportPhase = 'pick' | 'ready' | 'invalid-file' | 'uploading' | 'report' | 'error';

export interface PickedPlanFile {
  asset: PlanImportFileAsset;
  name: string;
  sizeLabel: string;
  kind: SupportedPlanFormat | 'pdf' | 'unsupported';
  extension: string;
  valid: boolean;
  validationError?: string;
}

export interface PlanImportSnapshot {
  phase: PlanImportPhase;
  format: PlanImportFormat;
  file: PickedPlanFile | null;
  pdfFiles: PickedPlanFile[];
  pdfError: string | null;
  progress: PlanImportProgress | null;
  report: BackendImportReport | null;
  error: PlanImportError | null;
}

export interface PlanImportControllerDeps {
  service: PlanImportService;
  pickDocument: () => Promise<PlanImportFileAsset | null>;
  pickPdfDocuments: (layout: PdfImportLayout) => Promise<PlanImportFileAsset[]>;
  getToken: () => string | null;
  getIsOffline?: () => boolean;
  onUnauthorized: (expectedToken?: string) => Promise<void> | void;
  onSnapshot: (snapshot: PlanImportSnapshot) => void;
}

export interface PlanImportController {
  pickFile: () => Promise<void>;
  selectFile: (asset: PlanImportFileAsset) => void;
  setFormat: (format: PlanImportFormat) => void;
  selectPdfFiles: (assets: readonly PlanImportFileAsset[]) => void;
  removePdfFile: (index: number) => void;
  submit: () => Promise<void>;
  retry: () => Promise<void>;
  reset: () => void;
  getSnapshot: () => PlanImportSnapshot;
  dispose: () => void;
}

export const INITIAL_PLAN_IMPORT_SNAPSHOT: PlanImportSnapshot = {
  phase: 'pick',
  format: 'xlsx',
  file: null,
  pdfFiles: [],
  pdfError: null,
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
    lastModified: asset.lastModified,
    file: asset.file,
  };
}

function toPickedPdfFile(asset: PlanImportFileAsset): PickedPlanFile {
  const isPdf = isPdfFileName(asset.name);
  const withinLimit = asset.size === undefined || asset.size <= MAX_PLAN_FILE_SIZE_BYTES;
  const dot = asset.name.lastIndexOf('.');
  return {
    asset,
    name: asset.name,
    sizeLabel: formatFileSize(asset.size),
    kind: isPdf ? 'pdf' : 'unsupported',
    extension: dot >= 0 ? asset.name.slice(dot + 1).toUpperCase() : 'PLIK',
    valid: isPdf && withinLimit,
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
      ...INITIAL_PLAN_IMPORT_SNAPSHOT,
      phase: validation.valid ? 'ready' : 'invalid-file',
      file: pickedFile,
    });
  };

  const emitPdfSelection = (format: PlanImportFormat, assets: readonly PlanImportFileAsset[]) => {
    const layout = pdfLayoutForFormat(format);
    if (!layout) {
      return;
    }
    const status = derivePdfSelectionStatus(assets, layout);
    emit({
      ...INITIAL_PLAN_IMPORT_SNAPSHOT,
      phase: status.phase,
      format,
      pdfFiles: assets.map(toPickedPdfFile),
      pdfError: status.error,
    });
  };

  const applyMergedPdfSelection = (
    format: PlanImportFormat,
    current: readonly PlanImportFileAsset[],
    added: readonly PlanImportFileAsset[],
    layout: PdfImportLayout,
  ) => {
    const merged = mergePdfSelection(current, added, layout);
    if (!merged.ok) {
      emit({
        ...INITIAL_PLAN_IMPORT_SNAPSHOT,
        phase: 'invalid-file',
        format,
        pdfFiles: merged.files.map(toPickedPdfFile),
        pdfError: merged.error,
      });
      return;
    }
    emitPdfSelection(format, merged.files);
  };

  const setFormat = (format: PlanImportFormat) => {
    if (disposed || format === state.format) {
      return;
    }
    const previousLayout = pdfLayoutForFormat(state.format);
    const nextLayout = pdfLayoutForFormat(format);
    const keepSelection =
      previousLayout !== null &&
      nextLayout !== null &&
      (state.phase === 'pick' ||
        state.phase === 'ready' ||
        state.phase === 'invalid-file' ||
        (state.phase === 'error' && state.error === 'pdf-unknown-layout'));
    const carried = keepSelection ? state.pdfFiles.map((file) => file.asset) : [];
    cancelActiveUpload();
    pickSeq += 1;
    if (carried.length > 0 && nextLayout) {
      applyMergedPdfSelection(format, [], carried, nextLayout);
      return;
    }
    emit({ ...INITIAL_PLAN_IMPORT_SNAPSHOT, format });
  };

  const selectPdfFiles = (assets: readonly PlanImportFileAsset[]) => {
    const layout = pdfLayoutForFormat(state.format);
    if (disposed || !layout) {
      return;
    }
    cancelActiveUpload();
    pickSeq += 1;
    const keepCurrent = state.phase === 'pick' || state.phase === 'ready' || state.phase === 'invalid-file';
    const current = keepCurrent ? state.pdfFiles.map((file) => file.asset) : [];
    applyMergedPdfSelection(state.format, current, assets.map(cloneAsset), layout);
  };

  const removePdfFile = (index: number) => {
    if (disposed || inFlightUpload || !pdfLayoutForFormat(state.format)) {
      return;
    }
    emitPdfSelection(
      state.format,
      removePdfSelectionAt(
        state.pdfFiles.map((file) => file.asset),
        index,
      ),
    );
  };

  const pickFile = async () => {
    if (disposed) {
      return;
    }
    const myPickSeq = ++pickSeq;
    const layout = pdfLayoutForFormat(state.format);
    if (layout) {
      let assets: PlanImportFileAsset[] = [];
      try {
        assets = await deps.pickPdfDocuments(layout);
      } catch {
        return;
      }
      if (disposed || pickSeq !== myPickSeq || assets.length === 0) {
        return;
      }
      selectPdfFiles(assets);
      return;
    }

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

  const isSubmittable = (): boolean => {
    if (state.phase !== 'ready' && state.phase !== 'error') {
      return false;
    }
    const layout = pdfLayoutForFormat(state.format);
    if (layout) {
      return (
        derivePdfSelectionStatus(
          state.pdfFiles.map((file) => file.asset),
          layout,
        ).phase === 'ready'
      );
    }
    return Boolean(state.file?.valid);
  };

  const submit = async () => {
    if (disposed || inFlightUpload || deps.getIsOffline?.() || !isSubmittable()) {
      return;
    }

    const myRunId = ++runId;
    const selection: PlanImportSnapshot = { ...state, progress: null, report: null, error: null, pdfError: null };
    const layout = pdfLayoutForFormat(selection.format);
    const xlsxFile = selection.file;
    inFlightUpload = true;
    const abortController = new AbortController();
    activeAbortController = abortController;
    const requestToken = deps.getToken() ?? '';

    emit({ ...selection, phase: 'uploading' });

    const onProgress = (progress: PlanImportProgress) => {
      if (disposed || runId !== myRunId) {
        return;
      }
      emit({ ...selection, phase: 'uploading', progress });
    };

    let result: PlanImportResult;
    try {
      if (layout) {
        result = await deps.service.importPlanPdf({
          files: selection.pdfFiles.map((file) => file.asset),
          layout,
          token: requestToken,
          signal: abortController.signal,
          onProgress,
        });
      } else if (xlsxFile) {
        result = await deps.service.importPlanXlsx({
          file: xlsxFile.asset,
          token: requestToken,
          signal: abortController.signal,
          onProgress,
        });
      } else {
        result = { ok: false, error: 'invalid-input' };
      }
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
        ...selection,
        phase: 'report',
        report: adaptBackendImportReport(result.data, { simulated: Boolean(result.simulated) }),
      });
      return;
    }

    emit({ ...selection, phase: 'error', error: result.error });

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
    emit({ ...INITIAL_PLAN_IMPORT_SNAPSHOT, format: state.format });
  };

  const dispose = () => {
    disposed = true;
    cancelActiveUpload();
    pickSeq += 1;
  };

  return {
    pickFile,
    selectFile,
    setFormat,
    selectPdfFiles,
    removePdfFile,
    submit,
    retry,
    reset,
    getSnapshot,
    dispose,
  };
}

export interface PickedDocumentAssetLike {
  name: string;
  uri: string;
  mimeType?: string;
  size?: number;
  lastModified?: number;
  file?: Blob | File;
}

/** Normalizes a picked asset, revoking web `blob:` URIs when a `File` object is available. */
export function normalizePickedPlanAsset(asset: PickedDocumentAssetLike): PlanImportFileAsset {
  if (asset.file && typeof asset.uri === 'string' && asset.uri.startsWith('blob:')) {
    if (typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
      URL.revokeObjectURL(asset.uri);
    }
    return {
      name: asset.name,
      mimeType: asset.mimeType,
      size: asset.size,
      lastModified: asset.lastModified,
      file: asset.file,
    };
  }
  return {
    name: asset.name,
    uri: asset.uri,
    mimeType: asset.mimeType,
    size: asset.size,
    lastModified: asset.lastModified,
    file: asset.file,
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
  return normalizePickedPlanAsset(result.assets[0]);
}

/** Opens the system document picker for PDF plan files; FK Planer cards allow several files at once. */
export async function pickPdfDocumentAssets(layout: PdfImportLayout): Promise<PlanImportFileAsset[]> {
  const result = await DocumentPicker.getDocumentAsync({
    ...getPdfPickerOptions(layout),
    copyToCacheDirectory: true,
  });
  if (result.canceled || !result.assets) {
    return [];
  }
  return result.assets.map(normalizePickedPlanAsset);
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
      pickPdfDocuments: pickPdfDocumentAssets,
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

  const setFormat = useCallback((format: PlanImportFormat) => {
    controllerRef.current?.setFormat(format);
  }, []);

  const removePdfFile = useCallback((index: number) => {
    controllerRef.current?.removePdfFile(index);
  }, []);

  return {
    ...snapshot,
    targetCohortId,
    pickFile,
    submit,
    retry,
    reset,
    setFormat,
    removePdfFile,
  };
}
