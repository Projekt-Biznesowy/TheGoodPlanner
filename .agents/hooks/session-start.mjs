import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const rootDir = process.env.CLAUDE_PROJECT_DIR
  ? path.resolve(process.env.CLAUDE_PROJECT_DIR)
  : path.resolve(scriptDir, '../..');
const sectionsDir = path.resolve(rootDir, 'docs', 'sections');

function getCurrentBranch() {
  try {
    return execFileSync('git', ['branch', '--show-current'], {
      cwd: rootDir,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch {
    return '';
  }
}

function extractCurrentState(content) {
  const lines = content.split(/\r?\n/);
  const startIndex = lines.findIndex((line) => /^##\s+Current state\s*$/i.test(line.trim()));
  if (startIndex === -1) {
    return '';
  }

  const stateLines = [];
  for (let i = startIndex + 1; i < lines.length; i += 1) {
    if (/^##\s+/.test(lines[i])) {
      break;
    }
    const trimmed = lines[i].trim();
    if (/^~~.*~~/.test(trimmed)) {
      continue;
    }
    stateLines.push(lines[i]);
  }
  return stateLines.join('\n').trim();
}

function loadSectionStates() {
  if (!fs.existsSync(sectionsDir)) {
    return [];
  }

  const entries = fs.readdirSync(sectionsDir, { withFileTypes: true });
  const results = [];

  for (const entry of entries) {
    if (!entry.isDirectory()) {
      continue;
    }
    const sectionPath = path.join(sectionsDir, entry.name);
    const todoFiles = fs
      .readdirSync(sectionPath)
      .filter((file) => file.endsWith('_todo.md'))
      .sort();

    for (const todoFile of todoFiles) {
      const fullPath = path.join(sectionPath, todoFile);
      const content = fs.readFileSync(fullPath, 'utf8');
      const currentState = extractCurrentState(content);
      results.push({
        section: entry.name,
        file: path.relative(rootDir, fullPath).replaceAll('\\', '/'),
        currentState: currentState || '(no "## Current state" section found)',
      });
    }
  }

  return results.sort((a, b) => a.section.localeCompare(b.section));
}

function matchesBranch(branch, item) {
  if (!branch) {
    return false;
  }
  const lowerBranch = branch.toLowerCase();
  if (lowerBranch.includes(item.section.toLowerCase())) {
    return true;
  }
  const ticketMatch = branch.match(/SCRUM-\d+/i);
  if (ticketMatch) {
    const ticketPattern = new RegExp(`\\b${ticketMatch[0]}(?!\\d)`, 'i');
    return ticketPattern.test(item.currentState);
  }
  return false;
}

const branch = getCurrentBranch();
const states = loadSectionStates();

console.log(`[CONTINUITY] Branch: ${branch || '(detached or unknown)'}`);

if (states.length === 0) {
  console.log('[CONTINUITY] No section todo files found in docs/sections/*/*_todo.md.');
  process.exit(0);
}

const matched = states.filter((item) => matchesBranch(branch, item));
const others = states.filter((item) => !matched.includes(item));

if (matched.length > 0) {
  console.log('\nActive section(s) matching current branch:');
  for (const item of matched) {
    console.log(`\n### ${item.section} (${item.file})`);
    console.log(item.currentState);
  }
}

if (others.length > 0) {
  console.log(matched.length > 0 ? '\nOther sections:' : '\nSection states:');
  for (const item of others) {
    const summary = item.currentState.replace(/\s+/g, ' ').trim();
    const shortSummary = summary.length > 180 ? `${summary.slice(0, 177)}...` : summary;
    console.log(`- **${item.section}** (${item.file}): ${shortSummary}`);
  }
}
