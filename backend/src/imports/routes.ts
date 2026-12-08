import path from 'node:path';
import type { FastifyInstance } from 'fastify';
import type { PlanImportRepo } from './import-repo.ts';
import {
  hasValidSpreadsheetSignature,
  InvalidXlsxError,
  parsePlanXlsx,
} from './plan-parser.ts';

export const MAX_XLSX_UPLOAD_BYTES = 10 * 1024 * 1024;
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ALLOWED_EXTENSIONS = new Set(['.xlsx', '.xls']);

function sanitizeFileName(raw: string | undefined): string | null {
  if (!raw || !raw.trim()) return null;
  const base = raw.trim().split(/[\\/]/).pop() ?? '';
  const cleaned = [...base]
    .filter((ch) => {
      const code = ch.charCodeAt(0);
      return code >= 0x20 && code !== 0x7f;
    })
    .join('')
    .trim()
    .slice(0, 255);
  return cleaned.length > 0 ? cleaned : null;
}

function hasAllowedExtension(fileName: string): boolean {
  return ALLOWED_EXTENSIONS.has(path.extname(fileName).toLowerCase());
}

function isFileTooLargeError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  return (error as { code?: unknown }).code === 'FST_REQ_FILE_TOO_LARGE';
}

export function importRoutes(app: FastifyInstance, { planImports }: { planImports: PlanImportRepo }): void {
  app.post(
    '/imports/xlsx',
    { config: { access: { action: 'import-plan' } } },
    async (request, reply) => {
      if (!request.isMultipart()) {
        return reply.code(400).send({ error: 'invalid-input' });
      }

      let cohortId: string | undefined;
      let fileName: string | null = null;
      let fileBuffer: Buffer | undefined;

      try {
        for await (const part of request.parts()) {
          if (part.type === 'field') {
            if (part.fieldname === 'cohortId' && typeof part.value === 'string') {
              cohortId = part.value.trim();
            }
            continue;
          }

          if (part.fieldname === 'file' && !fileBuffer) {
            fileName = sanitizeFileName(part.filename);
            fileBuffer = await part.toBuffer();
            if (part.file.truncated) {
              return reply.code(413).send({ error: 'file-too-large' });
            }
          } else {
            await part.toBuffer();
            if (part.file.truncated) {
              return reply.code(413).send({ error: 'file-too-large' });
            }
          }
        }
      } catch (error) {
        if (isFileTooLargeError(error)) {
          return reply.code(413).send({ error: 'file-too-large' });
        }
        return reply.code(400).send({ error: 'invalid-input' });
      }

      if (!cohortId || !UUID_REGEX.test(cohortId) || !fileBuffer || !fileName) {
        return reply.code(400).send({ error: 'invalid-input' });
      }

      if (!hasAllowedExtension(fileName) || !hasValidSpreadsheetSignature(fileBuffer)) {
        return reply.code(422).send({ error: 'invalid-xlsx' });
      }

      const cohort = await planImports.findCohort(cohortId);
      if (!cohort) {
        return reply.code(404).send({ error: 'not-found' });
      }

      let parsed;
      try {
        parsed = parsePlanXlsx(fileBuffer, { cohort, fileName });
      } catch (error) {
        if (error instanceof InvalidXlsxError) {
          return reply.code(422).send({ error: 'invalid-xlsx' });
        }
        throw error;
      }

      const uploadedBy = request.principal?.id;
      if (!uploadedBy) {
        return reply.code(401).send({ error: 'unauthorized' });
      }

      const result = await planImports.importPlan({
        cohortId,
        uploadedBy,
        fileName,
        fileBuffer,
        parsed,
      });

      if (!result.found) {
        return reply.code(404).send({ error: 'not-found' });
      }

      return reply
        .code(201)
        .header('X-Plan-Version', String(result.planVersion))
        .header('X-Plan-Hash', result.planHash)
        .send({
          importId: result.importId,
          cohortId: result.cohortId,
          status: result.status,
          fileName: result.fileName,
          fileSize: result.fileSize,
          fileSha256: result.fileSha256,
          newCount: result.newCount,
          changedCount: result.changedCount,
          conflictCount: result.conflictCount,
          planVersion: result.planVersion,
          planHash: result.planHash,
          report: result.report,
          completedAt: result.completedAt,
        });
    },
  );
}
