import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const backendDir = path.join(root, 'backend');
const readerDir = path.join(backendDir, 'pdf-reader');
const venvDir = path.join(readerDir, '.venv');
const stampFile = path.join(venvDir, '.requirements-sha256');
const isWindows = process.platform === 'win32';
const WEB_PORT = 8081;

function fail(message) {
  console.error(`dev:all: ${message}`);
  process.exit(1);
}

function step(message) {
  console.log(`\n== ${message}`);
}

function shellLine(command, args) {
  return [command, ...args].join(' ');
}

function probe(command, args) {
  const result = spawnSync(command, args, { encoding: 'utf8', cwd: root });
  if (result.error || result.status !== 0) return null;
  return `${result.stdout}${result.stderr}`.trim();
}

function runStep(command, args, failure) {
  const result = spawnSync(shellLine(command, args), { stdio: 'inherit', cwd: root, shell: true });
  if (result.status !== 0) fail(failure);
}

function findPython() {
  const candidates = isWindows
    ? [{ command: 'py', args: ['-3.13'] }]
    : [
        { command: 'python3.13', args: [] },
        { command: 'python3', args: [] },
      ];
  for (const candidate of candidates) {
    const version = probe(candidate.command, [...candidate.args, '--version']);
    if (version && version.startsWith('Python 3.13')) return candidate;
  }
  return null;
}

function readEnvFileValue(file, key) {
  if (!fs.existsSync(file)) return '';
  const line = fs
    .readFileSync(file, 'utf8')
    .split(/\r?\n/)
    .find((entry) => entry.trim().startsWith(`${key}=`));
  if (!line) return '';
  return line.slice(line.indexOf('=') + 1).trim().replace(/^"(.*)"$/, '$1');
}

function backendEnvValue(key) {
  return process.env[key] ?? readEnvFileValue(path.join(backendDir, '.env'), key);
}

function rootEnvValue(key) {
  return process.env[key] ?? readEnvFileValue(path.join(root, '.env'), key);
}

function hasRootEnvKey(key) {
  return rootEnvValue(key).trim() !== '';
}

function checkPrerequisites() {
  step('Checking prerequisites');
  if (!probe('docker', ['info', '--format', '{{.ServerVersion}}'])) {
    fail('Docker is not running. Start Docker Desktop and run the command again.');
  }
  if (!fs.existsSync(path.join(backendDir, '.env'))) {
    fail('backend/.env is missing. Copy backend/.env.example to backend/.env and set CODE_HMAC_KEY.');
  }
  const origins = backendEnvValue('CORS_ORIGINS')
    .split(',')
    .map((origin) => origin.trim());
  if (!origins.includes(`http://localhost:${WEB_PORT}`)) {
    fail(
      `CORS_ORIGINS in backend/.env must include http://localhost:${WEB_PORT} (see backend/.env.example), otherwise the browser blocks the API.`,
    );
  }
  const python = findPython();
  if (!python) {
    fail(
      isWindows
        ? 'Python 3.13 is missing (`py -3.13 --version` fails). Install it from python.org.'
        : 'Python 3.13 is missing (`python3.13` or `python3` must be 3.13). Install it first.',
    );
  }
  if (!fs.existsSync(path.join(backendDir, 'node_modules'))) {
    console.log('backend/node_modules is missing, installing backend dependencies.');
    runStep('npm', ['--prefix', 'backend', 'install'], 'npm --prefix backend install failed.');
  }
  return python;
}

function ensureReaderVenv(python) {
  const requirements = path.join(readerDir, 'requirements.txt');
  const hash = createHash('sha256').update(fs.readFileSync(requirements)).digest('hex');
  const venvPython = path.join(venvDir, isWindows ? 'Scripts/python.exe' : 'bin/python');
  const stamped = fs.existsSync(stampFile) ? fs.readFileSync(stampFile, 'utf8').trim() : null;
  if (fs.existsSync(venvPython) && stamped === hash) {
    console.log('PDF reader venv is up to date.');
    return;
  }
  if (!fs.existsSync(venvPython)) {
    const created = spawnSync(python.command, [...python.args, '-m', 'venv', venvDir], {
      stdio: 'inherit',
      cwd: root,
    });
    if (created.status !== 0) fail('Creating backend/pdf-reader/.venv failed.');
  }
  const installed = spawnSync(venvPython, ['-m', 'pip', 'install', '-r', requirements], {
    stdio: 'inherit',
    cwd: root,
  });
  if (installed.status !== 0) fail('Installing backend/pdf-reader/requirements.txt failed.');
  fs.writeFileSync(stampFile, hash);
}

const children = [];
let stopping = false;

function killTree(child) {
  if (child.exitCode !== null || child.pid === undefined) return;
  if (isWindows) {
    spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
  } else {
    try {
      process.kill(-child.pid, 'SIGTERM');
    } catch {
      child.kill('SIGTERM');
    }
  }
}

function stopAll(code) {
  if (stopping) return;
  stopping = true;
  children.forEach(killTree);
  setTimeout(() => process.exit(code), 500);
}

function prefixLines(stream, prefix, target) {
  let pending = '';
  stream.setEncoding('utf8');
  stream.on('data', (chunk) => {
    const lines = (pending + chunk).split(/\r?\n/);
    pending = lines.pop() ?? '';
    for (const line of lines) target.write(`${prefix} ${line}\n`);
  });
  stream.on('end', () => {
    if (pending) target.write(`${prefix} ${pending}\n`);
  });
}

function start(prefix, command, args, env) {
  const child = spawn(shellLine(command, args), {
    cwd: root,
    shell: true,
    detached: !isWindows,
    env: { ...process.env, ...env },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  children.push(child);
  prefixLines(child.stdout, prefix, process.stdout);
  prefixLines(child.stderr, prefix, process.stderr);
  child.on('exit', (code) => {
    if (!stopping) console.error(`${prefix} exited with code ${code}, stopping the other process.`);
    stopAll(stopping ? 0 : (code ?? 1));
  });
}

const python = checkPrerequisites();

step('Starting PostgreSQL and Mailpit');
runStep(
  'docker',
  ['compose', '-f', 'backend/docker-compose.yml', 'up', '-d', '--wait'],
  'docker compose up failed. Check that POSTGRES_PASSWORD is set in backend/.env and that ports 54330-54332 are free.',
);

step('Applying migrations');
runStep(
  'npm',
  ['--prefix', 'backend', 'run', 'db:migrate'],
  'db:migrate failed. If the local database comes from an older schema, run `npm --prefix backend run db:reset` (it drops local data).',
);

step('Preparing the PDF reader venv');
ensureReaderVenv(python);

const apiUrl =
  rootEnvValue('EXPO_PUBLIC_API_URL').trim() || `http://localhost:${backendEnvValue('PORT').trim() || '3000'}`;
if (!hasRootEnvKey('EXPO_PUBLIC_DEFAULT_COHORT_ID')) {
  console.warn(
    'dev:all: EXPO_PUBLIC_DEFAULT_COHORT_ID is not set (shell or root .env); the import screen will not know the target cohort. See SETUP.md.',
  );
}

step(`Starting backend and web app (API ${apiUrl}, web http://localhost:${WEB_PORT}), Ctrl+C stops both`);
start('[api]', 'npm', ['--prefix', 'backend', 'run', 'dev'], {});
start('[web]', 'npx', ['expo', 'start', '--web', '--port', String(WEB_PORT)], {
  EXPO_PUBLIC_API_URL: apiUrl,
});

process.on('SIGINT', () => stopAll(0));
process.on('SIGTERM', () => stopAll(0));
