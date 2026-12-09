import { MAX_PDF_FILES_PER_LAYOUT } from '@/data/import-file';
import { resolveConfiguredCohortId } from '@/services/plan-import-http';
import type {
  ImportPlanPdfInput,
  PlanImportResult,
  PlanImportService,
} from '@/services/plan-import-types';

const MOCK_COHORT_ID = '11111111-1111-4111-8111-111111111101';
const MOCK_FILE_SHA256 = '0'.repeat(64);
const CLASSES_PER_GRID_PLAN = 15;
const CLASSES_PER_CARDS_DAY = 6;

export interface PlanImportMockOptions {
  delayMs?: number;
  now?: () => Date;
}

function wait(delayMs: number, signal?: AbortSignal): Promise<boolean> {
  return new Promise((resolve) => {
    if (signal?.aborted) {
      resolve(false);
      return;
    }
    const onAbort = () => {
      clearTimeout(timer);
      resolve(false);
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve(true);
    }, delayMs);
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

export function createPlanImportMockService(options: PlanImportMockOptions = {}): PlanImportService {
  const delayMs = options.delayMs ?? 600;
  const now = options.now ?? (() => new Date());
  let planVersion = 1;
  let importCount = 0;

  return {
    async importPlanXlsx(): Promise<PlanImportResult> {
      return { ok: false, error: 'api-not-configured' };
    },

    async importPlanPdf(input: ImportPlanPdfInput): Promise<PlanImportResult> {
      if (input.signal?.aborted) {
        return { ok: false, error: 'aborted' };
      }
      const { files, layout } = input;
      if (files.length < 1 || files.length > MAX_PDF_FILES_PER_LAYOUT[layout]) {
        return { ok: false, error: 'invalid-input' };
      }
      if (!input.token.trim()) {
        return { ok: false, error: 'unauthorized' };
      }
      if (files.some((file) => !/\.pdf$/i.test(file.name.trim()))) {
        return { ok: false, error: 'invalid-pdf' };
      }

      const totalBytes = files.reduce((sum, file) => sum + (file.size ?? 0), 0);
      input.onProgress?.({ phase: 'uploading', loadedBytes: 0, totalBytes, percent: 0 });
      if (!(await wait(delayMs / 2, input.signal))) {
        return { ok: false, error: 'aborted' };
      }
      input.onProgress?.({ phase: 'processing', loadedBytes: totalBytes, totalBytes, percent: 100 });
      if (!(await wait(delayMs / 2, input.signal))) {
        return { ok: false, error: 'aborted' };
      }

      importCount += 1;
      planVersion += 1;
      return {
        ok: true,
        simulated: true,
        data: {
          importId: `mock-pdf-import-${importCount}`,
          cohortId: resolveConfiguredCohortId(input.cohortId) ?? MOCK_COHORT_ID,
          status: 'COMPLETED',
          fileName: files.map((file) => file.name.trim()).join(', '),
          fileSize: totalBytes,
          fileSha256: MOCK_FILE_SHA256,
          newCount: layout === 'grid' ? CLASSES_PER_GRID_PLAN : CLASSES_PER_CARDS_DAY * files.length,
          changedCount: 0,
          conflictCount: 0,
          planVersion,
          planHash: `sha256:mock-${planVersion}`,
          report: { warnings: [], errors: [] },
          completedAt: now().toISOString(),
        },
      };
    },
  };
}

export const planImportMockService: PlanImportService = createPlanImportMockService();
