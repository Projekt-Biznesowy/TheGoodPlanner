import {
  MAX_PDF_FILES_PER_LAYOUT,
  PDF_TOO_MANY_FILES_COPY,
  type PdfImportLayout,
  type PlanImportFileAsset,
  validatePdfFiles,
} from '@/data/import-file';

export type PlanImportFormat = 'xlsx' | 'pdf-grid' | 'pdf-cards';

export interface PlanImportFormatOption {
  value: PlanImportFormat;
  label: string;
  title: string;
  description: string;
  badge: string;
}

export const PLAN_IMPORT_FORMAT_OPTIONS: readonly PlanImportFormatOption[] = [
  {
    value: 'xlsx',
    label: 'Excel',
    title: 'Plik Excel (XLSX)',
    description: 'Plik XLSX lub XLS w formacie PK (maksymalnie 10 MB).',
    badge: 'XLSX / XLS',
  },
  {
    value: 'pdf-grid',
    label: 'PDF siatka',
    title: 'PDF – siatka (IMF)',
    description: 'Jeden plik PDF z tygodniową siatką zajęć w układzie IMF (maksymalnie 10 MB).',
    badge: 'PDF',
  },
  {
    value: 'pdf-cards',
    label: 'PDF karty',
    title: 'PDF – karty FK Planer',
    description: `Wydruki kart FK Planer, jeden plik PDF na dzień, razem najwyżej ${MAX_PDF_FILES_PER_LAYOUT.cards} plików (każdy do 10 MB).`,
    badge: 'PDF',
  },
];

export function getPlanImportFormatOption(format: PlanImportFormat): PlanImportFormatOption {
  return PLAN_IMPORT_FORMAT_OPTIONS.find((option) => option.value === format) ?? PLAN_IMPORT_FORMAT_OPTIONS[0];
}

export function pdfLayoutForFormat(format: PlanImportFormat): PdfImportLayout | null {
  switch (format) {
    case 'pdf-grid':
      return 'grid';
    case 'pdf-cards':
      return 'cards';
    default:
      return null;
  }
}

function sameAsset(a: PlanImportFileAsset, b: PlanImportFileAsset): boolean {
  if (a.name !== b.name || a.size !== b.size) {
    return false;
  }
  if (a.file && b.file && a.lastModified !== undefined && b.lastModified !== undefined) {
    return a.lastModified === b.lastModified;
  }
  if (a.uri && b.uri) {
    return a.uri === b.uri;
  }
  return false;
}

export type MergePdfSelectionResult =
  | { ok: true; files: PlanImportFileAsset[] }
  | { ok: false; issue: 'too-many-files'; error: string; files: PlanImportFileAsset[] };

export function mergePdfSelection(
  current: readonly PlanImportFileAsset[],
  added: readonly PlanImportFileAsset[],
  layout: PdfImportLayout,
): MergePdfSelectionResult {
  if (added.length === 0) {
    return { ok: true, files: [...current] };
  }
  if (layout === 'grid') {
    return { ok: true, files: [added[added.length - 1]] };
  }
  const limit = MAX_PDF_FILES_PER_LAYOUT[layout];
  const merged = [...current];
  for (const asset of added) {
    if (!merged.some((existing) => sameAsset(existing, asset))) {
      if (merged.length >= limit) {
        return {
          ok: false,
          issue: 'too-many-files',
          error: PDF_TOO_MANY_FILES_COPY[layout],
          files: [...current],
        };
      }
      merged.push(asset);
    }
  }
  return { ok: true, files: merged };
}

export function removePdfSelectionAt(
  current: readonly PlanImportFileAsset[],
  index: number,
): PlanImportFileAsset[] {
  return current.filter((_, i) => i !== index);
}

export function canAddMorePdfFiles(current: readonly PlanImportFileAsset[], layout: PdfImportLayout): boolean {
  return layout === 'cards' && current.length > 0 && current.length < MAX_PDF_FILES_PER_LAYOUT[layout];
}

export type PdfSelectionStatus =
  | { phase: 'pick'; error: null }
  | { phase: 'ready'; error: null }
  | { phase: 'invalid-file'; error: string; fileName?: string };

export function derivePdfSelectionStatus(
  files: readonly PlanImportFileAsset[],
  layout: PdfImportLayout,
): PdfSelectionStatus {
  if (files.length === 0) {
    return { phase: 'pick', error: null };
  }
  const validation = validatePdfFiles(files, layout);
  if (validation.valid) {
    return { phase: 'ready', error: null };
  }
  return { phase: 'invalid-file', error: validation.error, fileName: validation.fileName };
}

export function getPdfPickerOptions(layout: PdfImportLayout): { type: string; multiple: boolean } {
  return { type: 'application/pdf', multiple: layout === 'cards' };
}
