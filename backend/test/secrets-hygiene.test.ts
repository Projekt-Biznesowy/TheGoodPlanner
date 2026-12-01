import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const read = (name: string) => readFileSync(fileURLToPath(new URL(`../${name}`, import.meta.url)), 'utf8');

test('the backend gitignore lists the .env file', () => {
  const lines = read('.gitignore')
    .split(/\r?\n/)
    .map((line) => line.trim());
  assert.ok(lines.includes('.env'));
});

test('every password and secret in .env.example is a placeholder', () => {
  const entries = read('.env.example')
    .split(/\r?\n/)
    .filter((line) => line.trim() !== '' && !line.trim().startsWith('#'))
    .map((line) => {
      const index = line.indexOf('=');
      assert.ok(index > 0, line);
      return [line.slice(0, index).trim(), line.slice(index + 1).trim()] as const;
    });
  assert.ok(entries.length > 0);
  for (const [key, value] of entries) {
    if (/PASS|PWD/.test(key)) assert.ok(['change-me', 'change-me-demo-only'].includes(value), key);
    if (/_(URL|URI|DSN)$/.test(key) && value !== '') {
      assert.equal(decodeURIComponent(new URL(value).password), 'change-me', key);
    }
    if (/SECRET|TOKEN|KEY|CREDENTIAL/.test(key)) assert.equal(value, '', key);
  }
});
