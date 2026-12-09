import { Buffer } from 'node:buffer';
import { createHash } from 'node:crypto';
import path from 'node:path';
import type { FastifyInstance, FastifyReply } from 'fastify';
import type { PdfReaderConfig } from '../config.ts';
import type { ImportPlanSuccess, PlanImportRepo } from './import-repo.ts';
import type { PdfLayout } from './pdf-reader-map.ts';
import { createReaderSlots, runPdfReader, type PdfInputFile } from './pdf-reader-runner.ts';
import {
  hasValidSpreadsheetSignature,
  InvalidXlsxError,
  parsePlanXlsx,
} from './plan-parser.ts';

export const MAX_IMPORT_FILE_BYTES = 10 * 1024 * 1024;
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ALLOWED_EXTENSIONS = new Set(['.xlsx', '.xls']);
const MAX_PDF_FILES = 7;
export const MAX_CONCURRENT_PDF_READERS = 2;
const PDF_LAYOUTS: readonly string[] = ['grid', 'cards'] satisfies PdfLayout[];
const PDF_MAGIC = Buffer.from('%PDF');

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

function hasDuplicateContent(files: PdfInputFile[]): boolean {
  const hashes = new Set(files.map((file) => createHash('sha256').update(file.buffer).digest('hex')));
  return hashes.size !== files.length;
}

function hasAllowedExtension(fileName: string): boolean {
  return ALLOWED_EXTENSIONS.has(path.extname(fileName).toLowerCase());
}

function isFileTooLargeError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  return (error as { code?: unknown }).code === 'FST_REQ_FILE_TOO_LARGE';
}

function sendImportResult(reply: FastifyReply, result: ImportPlanSuccess) {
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
}

export function importRoutes(
  app: FastifyInstance,
  { planImports, pdfReader }: { planImports: PlanImportRepo; pdfReader: PdfReaderConfig },
): void {
  const readerSlots = createReaderSlots(MAX_CONCURRENT_PDF_READERS);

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

      return sendImportResult(reply, result);
    },
  );

  app.post(
    '/imports/pdf',
    { config: { access: { action: 'import-plan' } } },
    async (request, reply) => {
      if (!request.isMultipart()) {
        return reply.code(400).send({ error: 'invalid-input' });
      }

      let cohortId: string | undefined;
      let layout: string | undefined;
      const files: PdfInputFile[] = [];
      let missingName = false;

      try {
        for await (const part of request.parts({
          limits: { fileSize: MAX_IMPORT_FILE_BYTES, files: MAX_PDF_FILES, fields: 10 },
        })) {
          if (part.type === 'field') {
            if (typeof part.value === 'string') {
              if (part.fieldname === 'cohortId') cohortId = part.value.trim();
              if (part.fieldname === 'layout') layout = part.value.trim();
            }
            continue;
          }

          if (part.fieldname !== 'file') {
            part.file.resume();
            continue;
          }
          const buffer = await part.toBuffer();
          if (part.file.truncated) {
            return reply.code(413).send({ error: 'file-too-large' });
          }
          const name = sanitizeFileName(part.filename);
          if (!name) missingName = true;
          files.push({ name: name ?? '', buffer });
        }
      } catch (error) {
        if (isFileTooLargeError(error)) {
          return reply.code(413).send({ error: 'file-too-large' });
        }
        return reply.code(400).send({ error: 'invalid-input' });
      }

      if (
        !cohortId ||
        !UUID_REGEX.test(cohortId) ||
        !layout ||
        !PDF_LAYOUTS.includes(layout) ||
        missingName ||
        files.length < 1 ||
        files.length > MAX_PDF_FILES ||
        (layout === 'grid' && files.length !== 1) ||
        hasDuplicateContent(files)
      ) {
        return reply.code(400).send({ error: 'invalid-input' });
      }

      const allPdf = files.every(
        (file) =>
          path.extname(file.name).toLowerCase() === '.pdf' &&
          file.buffer.subarray(0, PDF_MAGIC.length).equals(PDF_MAGIC),
      );
      if (!allPdf) {
        return reply.code(422).send({ error: 'invalid-pdf' });
      }

      const cohort = await planImports.findCohort(cohortId);
      if (!cohort) {
        return reply.code(404).send({ error: 'not-found' });
      }

      const uploadedBy = request.principal?.id;
      if (!uploadedBy) {
        return reply.code(401).send({ error: 'unauthorized' });
      }

      const release = readerSlots.tryAcquire();
      if (!release) {
        return reply.code(503).send({ error: 'unavailable' });
      }
      let result;
      try {
        const outcome = await runPdfReader(files, layout as PdfLayout, {
          ...pdfReader,
          onCleanupError: (error) => request.log.warn({ err: error }, 'PDF reader temp folder not removed'),
        });
        if (!outcome.ok) {
          if (outcome.error === 'reader-internal-error') {
            request.log.error({ detail: outcome.detail }, 'PDF reader failed');
            return reply.code(500).send({ error: 'internal' });
          }
          return reply.code(422).send({ error: outcome.error });
        }

        const fileName = files.map((file) => file.name).join(', ');
        const fileBuffer =
          files.length === 1 ? files[0].buffer : Buffer.concat(files.map((file) => file.buffer));
        files.length = 0;

        result = await planImports.importPlan({
          cohortId,
          uploadedBy,
          fileName,
          fileBuffer,
          parsed: outcome.parsed,
        });
      } finally {
        release();
      }

      if (!result.found) {
        return reply.code(404).send({ error: 'not-found' });
      }

      return sendImportResult(reply, result);
    },
  );
}
