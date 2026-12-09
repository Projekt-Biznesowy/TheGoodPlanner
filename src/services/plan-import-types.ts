export type XlsxImportStatus = 'IN_PROGRESS' | 'COMPLETED' | 'ERROR';

export interface XlsxImportReport {
  warnings: string[];
  errors: string[];
}

export interface XlsxImportResponse {
  importId: string;
  cohortId: string;
  status: XlsxImportStatus;
  fileName: string;
  fileSize: number;
  fileSha256: string;
  newCount: number;
  changedCount: number;
  conflictCount: number;
  planVersion: number;
  planHash: string;
  report: XlsxImportReport;
  completedAt: string;
}

export type PdfImportLayout = 'grid' | 'cards';

export const PDF_IMPORT_MAX_FILES = 7;

export type PdfImportError =
  | Exclude<PlanImportError, 'invalid-xlsx'>
  | 'invalid-pdf'
  | 'pdf-no-text-layer'
  | 'pdf-unknown-layout'
  | 'pdf-reader-timeout'
  | 'unavailable';

export type PdfImportResult =
  | { ok: true; data: XlsxImportResponse }
  | { ok: false; error: PdfImportError; status?: number };

export interface PlanImportFileAsset {
  name: string;
  uri?: string;
  mimeType?: string;
  size?: number;
  /** Present on web via expo-document-picker (`asset.file`). */
  file?: Blob | File;
}

export type PlanImportProgressPhase = 'uploading' | 'processing';

export interface PlanImportProgress {
  phase: PlanImportProgressPhase;
  loadedBytes: number;
  totalBytes: number | null;
  percent: number | null;
}

export type PlanImportError =
  | 'api-not-configured'
  | 'cohort-not-configured'
  | 'invalid-input'
  | 'unauthorized'
  | 'forbidden'
  | 'not-found'
  | 'file-too-large'
  | 'invalid-xlsx'
  | 'server-error'
  | 'network-error'
  | 'aborted';

export type PlanImportResult =
  | { ok: true; data: XlsxImportResponse }
  | { ok: false; error: PlanImportError; status?: number };

export interface ImportPlanXlsxInput {
  file: PlanImportFileAsset;
  token: string;
  cohortId?: string;
  onProgress?: (progress: PlanImportProgress) => void;
  signal?: AbortSignal;
}

export interface ImportPlanPdfInput {
  files: PlanImportFileAsset[];
  layout: PdfImportLayout;
  token: string;
  cohortId?: string;
  onProgress?: (progress: PlanImportProgress) => void;
  signal?: AbortSignal;
}

export interface PlanImportService {
  importPlanXlsx(input: ImportPlanXlsxInput): Promise<PlanImportResult>;
}
