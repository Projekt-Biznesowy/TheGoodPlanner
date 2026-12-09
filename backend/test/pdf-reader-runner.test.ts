import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { loadPdfReaderConfig, pdfReaderStartupWarning } from '../src/config.ts';
import { createReaderSlots, runPdfReader } from '../src/imports/pdf-reader-runner.ts';
import { readerSkipReason } from './support/pdf-reader.ts';

const FIXTURES = path.resolve(import.meta.dirname, '..', 'pdf-reader', 'tests', 'fixtures');
const config = loadPdfReaderConfig();
const skipWithoutPython = readerSkipReason(config.pythonPath);

function fixture(name: string) {
  return { name, buffer: readFileSync(path.join(FIXTURES, name)) };
}

function tempDirs(): string[] {
  return readdirSync(os.tmpdir()).filter((entry) => entry.startsWith('pdf-import-'));
}

test('the IMF grid fixture is read into 15 entries', { skip: skipWithoutPython }, async () => {
  const outcome = await runPdfReader([fixture('imf-ft-1.pdf')], 'grid', config);

  assert.equal(outcome.ok, true);
  assert.ok(outcome.ok);
  assert.equal(outcome.parsed.entries.length, 15);
  assert.deepEqual(outcome.parsed.errors, []);
});

test('the FK Planer fixture is read into 8 entries with the uploaded file name in warnings', { skip: skipWithoutPython }, async () => {
  const outcome = await runPdfReader([fixture('inf-st-fkplaner.pdf')], 'cards', config);

  assert.ok(outcome.ok);
  assert.equal(outcome.parsed.entries.length, 8);
  for (const warning of outcome.parsed.warnings) {
    assert.ok(!warning.includes('file-0.pdf'));
  }
});

test('bytes that are not a PDF give invalid-pdf', { skip: skipWithoutPython }, async () => {
  const outcome = await runPdfReader(
    [{ name: 'fake.pdf', buffer: Buffer.from('%PDF-1.4 not really a pdf') }],
    'grid',
    config,
  );

  assert.deepEqual(outcome, { ok: false, error: 'invalid-pdf' });
});

test('a card print sent as grid gives pdf-unknown-layout', { skip: skipWithoutPython }, async () => {
  const outcome = await runPdfReader([fixture('inf-st-fkplaner.pdf')], 'grid', config);

  assert.deepEqual(outcome, { ok: false, error: 'pdf-unknown-layout' });
});

test('a run longer than the time limit gives pdf-reader-timeout and leaves no temp directory', { skip: skipWithoutPython }, async () => {
  const before = tempDirs();
  const outcome = await runPdfReader([fixture('imf-ft-1.pdf')], 'grid', { ...config, timeoutMs: 1 });

  assert.deepEqual(outcome, { ok: false, error: 'pdf-reader-timeout' });
  assert.deepEqual(tempDirs(), before);
});

test('the temp directory is removed after a successful run', { skip: skipWithoutPython }, async () => {
  const before = tempDirs();
  await runPdfReader([fixture('imf-ft-1.pdf')], 'grid', config);

  assert.deepEqual(tempDirs(), before);
});

test('output above the size cap gives reader-internal-error', { skip: skipWithoutPython }, async () => {
  const outcome = await runPdfReader([fixture('imf-ft-1.pdf')], 'grid', { ...config, maxStdoutBytes: 100 });

  assert.equal(outcome.ok, false);
  assert.ok(!outcome.ok);
  assert.equal(outcome.error, 'reader-internal-error');
});

test('a missing interpreter gives reader-internal-error without throwing', async () => {
  const before = tempDirs();
  const outcome = await runPdfReader([{ name: 'a.pdf', buffer: Buffer.from('%PDF-') }], 'grid', {
    pythonPath: path.join(os.tmpdir(), 'no-such-python-interpreter'),
    timeoutMs: 5000,
  });

  assert.ok(!outcome.ok);
  assert.equal(outcome.error, 'reader-internal-error');
  assert.deepEqual(tempDirs(), before);
});

test('loadPdfReaderConfig defaults to the venv interpreter and a 20 second limit', () => {
  const loaded = loadPdfReaderConfig({});

  assert.equal(loaded.timeoutMs, 20000);
  assert.match(loaded.pythonPath, /pdf-reader[\\/]\.venv[\\/](Scripts[\\/]python\.exe|bin[\\/]python)$/);
});

test('loadPdfReaderConfig reads the interpreter and the limit from the environment', () => {
  const loaded = loadPdfReaderConfig({ PDF_READER_PYTHON: ' /opt/py/bin/python ', PDF_READER_TIMEOUT_MS: '5000' });

  assert.deepEqual(loaded, { pythonPath: '/opt/py/bin/python', timeoutMs: 5000 });
});

test('loadPdfReaderConfig treats empty values as unset', () => {
  const loaded = loadPdfReaderConfig({ PDF_READER_PYTHON: '', PDF_READER_TIMEOUT_MS: '' });

  assert.equal(loaded.timeoutMs, 20000);
});

test('loadPdfReaderConfig rejects a non numeric or out of range limit', () => {
  for (const value of ['abc', '0', '-5', '1.5', '999999999']) {
    assert.throws(() => loadPdfReaderConfig({ PDF_READER_TIMEOUT_MS: value }), /PDF_READER_TIMEOUT_MS/);
  }
});

function fakeReader(
  t: { after: (fn: () => void) => void },
  document: unknown,
  exitCode = 0,
  stderrText = '',
) {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'fake-reader-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const scriptPath = path.join(dir, 'reader.mjs');
  writeFileSync(
    scriptPath,
    `process.stdout.write(${JSON.stringify(JSON.stringify(document))}); if (${JSON.stringify(stderrText)}) process.stderr.write(${JSON.stringify(stderrText)}); process.exitCode = ${exitCode};`,
  );
  return { pythonPath: process.execPath, scriptPath, timeoutMs: 10_000 };
}

const PDF = { name: 'plan.pdf', buffer: Buffer.from('%PDF-') };
const CLASS = {
  file: 'file-0.pdf',
  page: 1,
  day: 'mon',
  start: '10:30',
  end: '12:00',
  subject: 'Algebra',
  kind: 'lecture',
  group: null,
  room: null,
  lecturer: null,
  week: null,
};

test('a reader class with a date instead of a weekday gives pdf-unknown-layout', async (t) => {
  const options = fakeReader(t, { layout: 'grid', error: null, classes: [{ ...CLASS, day: '2026-12-01' }], warnings: [] });

  const outcome = await runPdfReader([PDF], 'grid', options);

  assert.deepEqual(outcome, { ok: false, error: 'pdf-unknown-layout' });
});

test('a reader success document of the wrong shape gives reader-internal-error', async (t) => {
  const options = fakeReader(t, { layout: 'grid', error: null, classes: 'none', warnings: [] });

  const outcome = await runPdfReader([PDF], 'grid', options);

  assert.ok(!outcome.ok);
  assert.equal(outcome.error, 'reader-internal-error');
});

test('a well-formed reader document is mapped to entries with the uploaded file name', async (t) => {
  const options = fakeReader(t, {
    layout: 'grid',
    error: null,
    classes: [CLASS],
    warnings: [{ file: 'file-0.pdf', page: 2, problem: 'unread-page', text: 'Legenda' }],
  });

  const outcome = await runPdfReader([PDF], 'grid', options);

  assert.ok(outcome.ok);
  assert.equal(outcome.parsed.entries.length, 1);
  assert.deepEqual(outcome.parsed.warnings, ['plan.pdf · s. 2 · Strona bez siatki planu, pominięto · Legenda']);
});

test('reader slots refuse a start above the limit until one is released', () => {
  const slots = createReaderSlots(1);

  const release = slots.tryAcquire();
  assert.ok(release);
  assert.equal(slots.tryAcquire(), null);
  release();
  release();
  const again = slots.tryAcquire();
  assert.ok(again);
  assert.equal(slots.tryAcquire(), null);
});

test('pdfReaderStartupWarning names a missing interpreter and is silent when it exists', () => {
  const config = { pythonPath: '/opt/missing/python', timeoutMs: 1000 };

  assert.match(pdfReaderStartupWarning(config, () => false) ?? '', /\/opt\/missing\/python/);
  assert.equal(pdfReaderStartupWarning(config, () => true), null);
});

test('a reader internal error uses error.detail when it is a non-empty string even if stderr is empty', async (t) => {
  const options = fakeReader(
    t,
    {
      layout: 'grid',
      error: { code: 'reader-internal-error', file: null, detail: 'RuntimeError: boom' },
      classes: [],
      warnings: [],
    },
    3,
  );

  const outcome = await runPdfReader([PDF], 'grid', options);

  assert.equal(outcome.ok, false);
  assert.ok(!outcome.ok);
  assert.equal(outcome.error, 'reader-internal-error');
  assert.match(outcome.detail, /RuntimeError: boom/);
});

test('a reader internal error falls back to stderr when error.detail is missing or not text', async (t) => {
  const options = fakeReader(
    t,
    {
      layout: 'grid',
      error: { code: 'reader-internal-error', file: null, detail: { reason: 42 } },
      classes: [],
      warnings: [],
    },
    3,
    'stderr diagnostic line',
  );

  const outcome = await runPdfReader([PDF], 'grid', options);

  assert.equal(outcome.ok, false);
  assert.ok(!outcome.ok);
  assert.equal(outcome.error, 'reader-internal-error');
  assert.match(outcome.detail, /stderr diagnostic line/);
});
