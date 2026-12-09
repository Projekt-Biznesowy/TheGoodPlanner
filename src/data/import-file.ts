import * as XLSX from 'xlsx';

export const MAX_PLAN_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

export type PdfImportLayout = 'grid' | 'cards';

export interface PlanImportFileAsset {
  name: string;
  uri?: string;
  mimeType?: string;
  size?: number;
  lastModified?: number;
  file?: Blob | File;
}

export type SupportedPlanFormat = 'xlsx' | 'xls';

export interface FileValidationResult {
  valid: boolean;
  kind: SupportedPlanFormat | 'unsupported';
  error?: string;
  extension: string;
}

export interface StoredPlanRecord {
  id: string;
  originalName: string;
  standardizedName: string;
  format: SupportedPlanFormat;
  sizeBytes: number;
  semester: string;
  uploadDate: string;
  uploader: string;
  convertedFromXls?: boolean;
  totalRows?: number;
  sheetNames?: string[];
  localFilePath?: string;
  localJsonPath?: string;
}

export interface ParsedPlanResult {
  sheetNames: string[];
  totalRows: number;
  sheets: Record<string, unknown[][]>;
}

/** Both modern XLSX and legacy XLS plans are accepted. */
export function classifyPickedFile(name: string): SupportedPlanFormat | 'unsupported' {
  const trimmed = name.trim();
  if (/\.xlsx$/i.test(trimmed)) {
    return 'xlsx';
  }
  if (/\.xls$/i.test(trimmed)) {
    return 'xls';
  }
  return 'unsupported';
}

/** Validates file extension and size limit. */
export function validatePlanFile(name: string, sizeBytes?: number): FileValidationResult {
  const extension = name.includes('.') ? name.split('.').pop()!.toUpperCase() : '?';
  const kind = classifyPickedFile(name);

  if (kind === 'unsupported') {
    return {
      valid: false,
      kind: 'unsupported',
      extension,
      error: 'Nieobsługiwany format pliku. Obsługiwane formaty to XLSX oraz XLS.',
    };
  }

  if (sizeBytes !== undefined && sizeBytes > MAX_PLAN_FILE_SIZE_BYTES) {
    return {
      valid: false,
      kind,
      extension,
      error: `Plik przekracza dopuszczalny limit rozmiaru (maksymalnie ${Math.round(MAX_PLAN_FILE_SIZE_BYTES / (1024 * 1024))} MB).`,
    };
  }

  return {
    valid: true,
    kind,
    extension,
  };
}

export const MAX_PDF_FILES_PER_LAYOUT: Record<PdfImportLayout, number> = { grid: 1, cards: 7 };

export type PdfFileIssue = 'no-files' | 'not-pdf' | 'file-too-large' | 'too-many-files';

export interface PdfFileCandidate {
  name: string;
  size?: number;
}

export type PdfFilesValidationResult =
  | { valid: true }
  | { valid: false; issue: PdfFileIssue; fileName?: string; error: string };

const MAX_PLAN_FILE_SIZE_MB = Math.round(MAX_PLAN_FILE_SIZE_BYTES / (1024 * 1024));

export const PDF_TOO_MANY_FILES_COPY: Record<PdfImportLayout, string> = {
  grid: 'Plan siatkowy IMF to jeden plik PDF. Wybierz dokładnie jeden plik.',
  cards: `Wydruk FK Planer to najwyżej ${MAX_PDF_FILES_PER_LAYOUT.cards} plików PDF (jeden na dzień). Usuń nadmiarowe pliki.`,
};

export function isPdfFileName(name: string): boolean {
  return /\.pdf$/i.test(name.trim());
}

export function validatePdfFiles(
  files: readonly PdfFileCandidate[],
  layout: PdfImportLayout,
): PdfFilesValidationResult {
  if (files.length === 0) {
    return { valid: false, issue: 'no-files', error: 'Wybierz co najmniej jeden plik PDF z planem.' };
  }

  if (files.length > MAX_PDF_FILES_PER_LAYOUT[layout]) {
    return { valid: false, issue: 'too-many-files', error: PDF_TOO_MANY_FILES_COPY[layout] };
  }

  for (const file of files) {
    if (!isPdfFileName(file.name)) {
      return {
        valid: false,
        issue: 'not-pdf',
        fileName: file.name,
        error: `Plik „${file.name}” nie jest plikiem PDF. Wybierz plik z rozszerzeniem .pdf.`,
      };
    }
    if (file.size !== undefined && file.size > MAX_PLAN_FILE_SIZE_BYTES) {
      return {
        valid: false,
        issue: 'file-too-large',
        fileName: file.name,
        error: `Plik „${file.name}” przekracza limit ${MAX_PLAN_FILE_SIZE_MB} MB na plik.`,
      };
    }
  }

  return { valid: true };
}

/** Standardizes file names to pattern: [KIERUNEK]-[ZIMA|LATO]-[ROK]-[ROK+1].[xlsx|xls] */
export function standardizePlanFileName(
  rawName: string,
  meta?: {
    fieldOfStudy?: string;
    semester?: 'ZIMA' | 'LATO';
    startYear?: number;
    endYear?: number;
    targetExtension?: SupportedPlanFormat;
  }
): string {
  const ext = meta?.targetExtension || (rawName.toLowerCase().endsWith('.xls') ? 'xls' : 'xlsx');

  if (meta?.fieldOfStudy && meta?.semester && meta?.startYear) {
    const end = meta.endYear ?? meta.startYear + 1;
    const cleanField = meta.fieldOfStudy.trim().toUpperCase().replace(/[\s_]+/g, '-');
    return `${cleanField}-${meta.semester}-${meta.startYear}-${end}.${ext}`;
  }

  // Attempt to parse existing raw name tokens
  const base = rawName.replace(/\.[^/.]+$/, '').trim();
  const tokens = base
    .replace(/[_\s]+/g, '-')
    .toUpperCase()
    .split('-')
    .filter(Boolean);

  const semesterToken = tokens.find((t) => t === 'ZIMA' || t === 'LATO') || 'ZIMA';
  const yearTokens = tokens.filter((t) => /^\d{4}$/.test(t));

  let startYear = 2026;
  let endYear = 2027;
  if (yearTokens.length >= 2) {
    startYear = parseInt(yearTokens[0], 10);
    endYear = parseInt(yearTokens[1], 10);
  } else if (yearTokens.length === 1) {
    startYear = parseInt(yearTokens[0], 10);
    endYear = startYear + 1;
  }

  const fieldTokens = tokens.filter(
    (t) => t !== 'PLAN' && t !== 'ZIMA' && t !== 'LATO' && !/^\d{4}$/.test(t)
  );
  let field = fieldTokens.join('-');
  if (!field) {
    field = 'PLAN';
  }

  // Common abbreviation expansion for readability
  if (field === 'INF') field = 'INFORMATYKA';
  if (field === 'MAT') field = 'MATEMATYKA';
  if (field === 'MAT-STOSOWANA') field = 'MATEMATYKA-STOSOWANA';

  return `${field}-${semesterToken}-${startYear}-${endYear}.${ext}`;
}

/** Converts legacy XLS binary buffer or base64 to modern XLSX, reducing file footprint. */
export function convertXlsToXlsxBuffer(input: ArrayBuffer | Uint8Array | string): {
  buffer: Uint8Array;
  originalSize: number;
  convertedSize: number;
  savedPercent: number;
} {
  const isBase64 = typeof input === 'string';
  const originalSize = isBase64
    ? Math.round((input.length * 3) / 4)
    : input.byteLength;
  const wb = isBase64
    ? XLSX.read(input, { type: 'base64' })
    : XLSX.read(input, { type: 'array' });

  const xlsxOutput = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  const convertedBuffer = new Uint8Array(xlsxOutput);
  const convertedSize = convertedBuffer.byteLength;
  const savedPercent = originalSize > 0 ? Math.round((1 - convertedSize / originalSize) * 100) : 0;

  return {
    buffer: convertedBuffer,
    originalSize,
    convertedSize,
    savedPercent,
  };
}

/** Preliminary parsing of schedule file and dumping JSON to DevTools console. */
export function parsePlanFileToJson(input: ArrayBuffer | Uint8Array | string): ParsedPlanResult {
  const isBase64 = typeof input === 'string';
  const wb = isBase64
    ? XLSX.read(input, { type: 'base64' })
    : XLSX.read(input, { type: 'array' });

  const sheetNames = wb.SheetNames;
  const sheets: Record<string, unknown[][]> = {};
  let totalRows = 0;

  sheetNames.forEach((name) => {
    const sheet = wb.Sheets[name];
    const data = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1 });
    sheets[name] = data;
    totalRows += data.length;
  });

  const result: ParsedPlanResult = {
    sheetNames,
    totalRows,
    sheets,
  };

  // DevTools console log requested in User Story
  if (typeof console !== 'undefined' && console.log) {
    console.log('[TheGoodPlanner] Sparsowany plan zajęć (JSON):', JSON.stringify(result, null, 2));
  }

  return result;
}

/** Reads picked file content cross-platform (Web, Android content:// and file://). */
export async function readPickedFileBytes(asset: {
  uri?: string;
  file?: File;
  size?: number;
}): Promise<{ data: ArrayBuffer | Uint8Array | string; byteLength: number } | null> {
  // 1. Browser/Web File API
  if (asset.file && typeof asset.file.arrayBuffer === 'function') {
    const buf = await asset.file.arrayBuffer();
    return { data: buf, byteLength: buf.byteLength };
  }

  // 2. React Native / Expo Native File System (Android content:// or file://)
  if (asset.uri) {
    try {
      const { File: ExpoFile } = await import('expo-file-system');
      if (ExpoFile) {
        const file = new ExpoFile(asset.uri);
        if (typeof file.arrayBuffer === 'function') {
          const buf = await file.arrayBuffer();
          return { data: buf, byteLength: buf.byteLength };
        }
      }
    } catch {
      // Fallback to legacy FileSystem readAsStringAsync below
    }

    try {
      const FileSystem = await import('expo-file-system/legacy');
      if (FileSystem && typeof FileSystem.readAsStringAsync === 'function') {
        const base64 = await FileSystem.readAsStringAsync(asset.uri, {
          encoding: 'base64',
        });
        const estBytes = asset.size ?? Math.round((base64.length * 3) / 4);
        return { data: base64, byteLength: estBytes };
      }
    } catch {
      // Fallback to fetch if not content://
    }

    if (!asset.uri.startsWith('content://')) {
      try {
        const res = await fetch(asset.uri);
        const buf = await res.arrayBuffer();
        return { data: buf, byteLength: buf.byteLength };
      } catch {
        // failed
      }
    }
  }

  return null;
}

/** Creates a stored plan record with metadata and assigned unique ID. */
export function createStoredPlanRecord(params: {
  originalName: string;
  standardizedName: string;
  format: SupportedPlanFormat;
  sizeBytes: number;
  semester: string;
  uploader: string;
  convertedFromXls?: boolean;
  totalRows?: number;
  sheetNames?: string[];
}): StoredPlanRecord {
  const id = `plan_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
  return {
    id,
    originalName: params.originalName,
    standardizedName: params.standardizedName,
    format: params.format,
    sizeBytes: params.sizeBytes,
    semester: params.semester,
    uploadDate: new Date().toISOString(),
    uploader: params.uploader,
    convertedFromXls: params.convertedFromXls,
    totalRows: params.totalRows,
    sheetNames: params.sheetNames,
  };
}

/** Picker sizes are bytes; the prototype shows whole kilobytes ("412 KB"). */
export function formatFileSize(bytes: number | undefined): string {
  if (bytes === undefined) {
    return '—';
  }
  const kilobytes = Math.round(bytes / 1024).toString();
  return `${kilobytes.replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} KB`;
}

