import { spawn, type ChildProcess } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { checkReaderOutput, mapReaderOutput, type PdfLayout } from './pdf-reader-map.ts';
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
  onCleanupError?: (error: unknown) => void;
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
const KILL_WAIT_MS = 5_000;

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

function waitForClose(child: ChildProcess): Promise<void> {
  if (child.exitCode !== null || child.signalCode !== null) return Promise.resolve();
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, KILL_WAIT_MS);
    const done = () => {
      clearTimeout(timer);
      resolve();
    };
    child.once('close', done);
    child.once('error', done);
  });
}

async function killTree(child: ChildProcess): Promise<void> {
  if (child.pid === undefined) return;
  const closed = waitForClose(child);
  if (process.platform === 'win32') {
    const killer = spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true });
    await waitForClose(killer);
  } else {
    try {
      process.kill(child.pid, 'SIGKILL');
    } catch {
      // already gone
    }
  }
  await closed;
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
      const result: RawRun = {
        kind,
        code,
        stdout: Buffer.concat(stdout).toString('utf8'),
        stderr: Buffer.concat(stderr).toString('utf8'),
      };
      if (kind === 'exit' || kind === 'spawn-error') {
        resolve(result);
        return;
      }
      child.stdout.destroy();
      child.stderr.destroy();
      void killTree(child).then(() => resolve(result));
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

export interface ReaderSlots {
  tryAcquire(): (() => void) | null;
}

export function createReaderSlots(max: number): ReaderSlots {
  let active = 0;
  return {
    tryAcquire() {
      if (active >= max) return null;
      active += 1;
      let released = false;
      return () => {
        if (released) return;
        released = true;
        active -= 1;
      };
    },
  };
}

function internal(detail: string): PdfReaderOutcome {
  return { ok: false, error: 'reader-internal-error', detail };
}

function interpret(run: RawRun, displayNames: Map<string, string>): PdfReaderOutcome {
  if (run.kind === 'timeout') return { ok: false, error: 'pdf-reader-timeout' };
  if (run.kind === 'spawn-error') return internal('cannot start the PDF reader interpreter');
  if (run.kind === 'overflow') return internal('PDF reader output exceeded the size limit');

  let output: unknown;
  try {
    output = JSON.parse(run.stdout);
  } catch {
    return internal(`PDF reader exit ${run.code}, unreadable output: ${run.stderr.slice(-500)}`);
  }

  const errorObj =
    typeof output === 'object' &&
    output !== null &&
    'error' in output &&
    typeof output.error === 'object' &&
    output.error !== null
      ? (output.error as { code?: unknown; detail?: unknown })
      : null;

  if (run.code === 1 && errorObj && typeof errorObj.code === 'string') {
    if (FILE_ERRORS.includes(errorObj.code)) {
      return { ok: false, error: errorObj.code as PdfReaderFileError };
    }
  }
  if (run.code === 0) {
    const checked = checkReaderOutput(output);
    if (checked.ok) return { ok: true, parsed: mapReaderOutput(checked.output, displayNames) };
    if (checked.reason === 'class') return { ok: false, error: 'pdf-unknown-layout' };
    return internal(`PDF reader exit 0: ${checked.detail}`);
  }
  const diagnostic =
    errorObj && typeof errorObj.detail === 'string' && errorObj.detail.trim().length > 0
      ? errorObj.detail
      : run.stderr;
  return internal(`PDF reader exit ${run.code}: ${diagnostic.slice(-500)}`);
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
    await rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }).catch((error: unknown) =>
      options.onCleanupError?.(error),
    );
  }
}
