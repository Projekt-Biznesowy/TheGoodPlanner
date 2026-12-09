import { existsSync } from 'node:fs';

export function readerSkipReason(pythonPath: string): string | false {
  if (existsSync(pythonPath)) return false;
  const reason = `PDF reader interpreter not found at ${pythonPath}; create backend/pdf-reader/.venv`;
  if (process.env.PDF_READER_REQUIRED === '1') throw new Error(`${reason} (PDF_READER_REQUIRED=1)`);
  return reason;
}
