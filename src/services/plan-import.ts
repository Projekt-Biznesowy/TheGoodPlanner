import { planImportHttpService, resolveConfiguredCohortId } from '@/services/plan-import-http';
import { planImportMockService } from '@/services/plan-import-mock';
import type { PlanImportService } from '@/services/plan-import-types';

export function isMockPlanImport(apiUrl: string | undefined = process.env.EXPO_PUBLIC_API_URL): boolean {
  return !apiUrl?.trim();
}

/**
 * Single plan-import client entry point used by UI screens and hooks.
 * Selects the mock or HTTP implementation in one line based on `EXPO_PUBLIC_API_URL`.
 */
export const planImportService: PlanImportService = isMockPlanImport()
  ? planImportMockService
  : planImportHttpService;

export { resolveConfiguredCohortId };

export type {
  ImportPlanPdfInput,
  ImportPlanXlsxInput,
  PdfImportLayout,
  PlanImportError,
  PlanImportFileAsset,
  PlanImportProgress,
  PlanImportProgressPhase,
  PlanImportResult,
  PlanImportService,
  XlsxImportReport,
  XlsxImportResponse,
  XlsxImportStatus,
} from '@/services/plan-import-types';
