import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { loadPdfReaderConfig } from '../src/config.ts';
import { runPdfReader } from '../src/imports/pdf-reader-runner.ts';

const FIXTURES = path.resolve(import.meta.dirname, '..', 'pdf-reader', 'tests', 'fixtures');
const config = loadPdfReaderConfig();
const skipWithoutPython = existsSync(config.pythonPath)
  ? false
  : `PDF reader interpreter not found at ${config.pythonPath}; create backend/pdf-reader/.venv`;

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
