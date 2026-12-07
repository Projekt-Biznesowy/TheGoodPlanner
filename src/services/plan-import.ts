import { planImportHttpService } from '@/services/plan-import-http';
import type { PlanImportService } from '@/services/plan-import-types';

/**
 * Single plan-import client entry point used by UI screens and hooks.
 */
export const planImportService: PlanImportService = planImportHttpService;

export type {
  ImportPlanXlsxInput,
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
