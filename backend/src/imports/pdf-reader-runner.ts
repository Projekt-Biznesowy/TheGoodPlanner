import { spawn } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { mapReaderOutput, type PdfLayout, type ReaderSuccess } from './pdf-reader-map.ts';
import type { ParsePlanResult } from './plan-parser.ts';

export type PdfReaderFileError =
  | 'invalid-pdf'
  | 'pdf-no-text-layer'
  | 'pdf-unknown-layout'
  | 'pdf-reader-timeout';

export type PdfReaderOutcome =
  | { ok: true; parsed: ParsePlanResult }
  | { ok: false; error: PdfReaderFileError }
  | { ok: false; error: 'reader-internal-error'; detail: string };

export interface PdfInputFile {
  name: string;
  buffer: Buffer;
}

export interface PdfReaderOptions {
  pythonPath: string;
  timeoutMs: number;
  maxStdoutBytes?: number;
  scriptPath?: string;
}

const DEFAULT_SCRIPT_PATH = path.resolve(import.meta.dirname, '..', '..', 'pdf-reader', 'read_pdf.py');
const DEFAULT_MAX_STDOUT_BYTES = 5 * 1024 * 1024;
const MAX_STDERR_BYTES = 16 * 1024;
const FILE_ERRORS: readonly string[] = [
  'invalid-pdf',
  'pdf-no-text-layer',
  'pdf-unknown-layout',
] satisfies PdfReaderFileError[];
const INHERITED_ENV = ['PATH', 'SystemRoot', 'SYSTEMROOT', 'TEMP', 'TMP', 'TMPDIR', 'LANG', 'LC_ALL'];

interface RawRun {
  kind: 'exit' | 'timeout' | 'overflow' | 'spawn-error';
  code?: number | null;
  stdout: string;
  stderr: string;
}

function childEnv(): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { PYTHONUTF8: '1', PYTHONIOENCODING: 'utf-8' };
  for (const name of INHERITED_ENV) {
    if (process.env[name] !== undefined) env[name] = process.env[name];
  }
  return env;
}

function killTree(pid: number | undefined): void {
  if (pid === undefined) return;
  if (process.platform === 'win32') {
    spawn('taskkill', ['/pid', String(pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true }).on(
      'error',
      () => {},
    );
    return;
  }
  try {
    process.kill(pid, 'SIGKILL');
  } catch {
    // already gone
  }
}

function runProcess(command: string, args: string[], timeoutMs: number, maxStdoutBytes: number): Promise<RawRun> {
  return new Promise((resolve) => {
    const child = spawn(command, args, {
      stdio: ['ignore', 'pipe', 'pipe'],
      shell: false,
      windowsHide: true,
      env: childEnv(),
    });
    const stdout: Buffer[] = [];
    const stderr: Buffer[] = [];
    let stdoutBytes = 0;
    let stderrBytes = 0;
    let settled = false;

    const finish = (kind: RawRun['kind'], code?: number | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (kind !== 'exit') {
        killTree(child.pid);
        child.stdout.destroy();
        child.stderr.destroy();
      }
      resolve({
        kind,
        code,
        stdout: Buffer.concat(stdout).toString('utf8'),
        stderr: Buffer.concat(stderr).toString('utf8'),
      });
    };

    const timer = setTimeout(() => finish('timeout'), timeoutMs);

    child.stdout.on('data', (chunk: Buffer) => {
      stdoutBytes += chunk.length;
      if (stdoutBytes > maxStdoutBytes) {
        finish('overflow');
        return;
      }
      stdout.push(chunk);
    });
    child.stderr.on('data', (chunk: Buffer) => {
      if (stderrBytes < MAX_STDERR_BYTES) {
        stderr.push(chunk);
        stderrBytes += chunk.length;
      }
    });
    child.on('error', () => finish('spawn-error'));
    child.on('close', (code) => finish('exit', code));
  });
}

function internal(detail: string): PdfReaderOutcome {
  return { ok: false, error: 'reader-internal-error', detail };
}

function interpret(run: RawRun, displayNames: Map<string, string>): PdfReaderOutcome {
  if (run.kind === 'timeout') return { ok: false, error: 'pdf-reader-timeout' };
  if (run.kind === 'spawn-error') return internal('cannot start the PDF reader interpreter');
  if (run.kind === 'overflow') return internal('PDF reader output exceeded the size limit');

  let output: { error: { code?: unknown } | null; classes?: unknown; warnings?: unknown; layout?: unknown };
  try {
    output = JSON.parse(run.stdout);
  } catch {
    return internal(`PDF reader exit ${run.code}, unreadable output: ${run.stderr.slice(-500)}`);
  }

  if (run.code === 1 && output.error && typeof output.error.code === 'string') {
    if (FILE_ERRORS.includes(output.error.code)) {
      return { ok: false, error: output.error.code as PdfReaderFileError };
    }
  }
  if (run.code === 0 && output.error === null && Array.isArray(output.classes) && Array.isArray(output.warnings)) {
    return { ok: true, parsed: mapReaderOutput(output as unknown as ReaderSuccess, displayNames) };
  }
  return internal(`PDF reader exit ${run.code}: ${run.stderr.slice(-500)}`);
}

export async function runPdfReader(
  files: PdfInputFile[],
  layout: PdfLayout,
  options: PdfReaderOptions,
): Promise<PdfReaderOutcome> {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'pdf-import-'));
  try {
    const displayNames = new Map<string, string>();
    const paths: string[] = [];
    for (const [index, file] of files.entries()) {
      const tempName = `file-${index}.pdf`;
      await writeFile(path.join(dir, tempName), file.buffer);
      displayNames.set(tempName, file.name);
      paths.push(path.join(dir, tempName));
    }
    const run = await runProcess(
      options.pythonPath,
      [options.scriptPath ?? DEFAULT_SCRIPT_PATH, ...paths, '--layout', layout],
      options.timeoutMs,
      options.maxStdoutBytes ?? DEFAULT_MAX_STDOUT_BYTES,
    );
    return interpret(run, displayNames);
  } catch (error) {
    return internal(error instanceof Error ? error.message : 'PDF reader runner failed');
  } finally {
    await rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }).catch(() => {});
  }
}
