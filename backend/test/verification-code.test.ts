import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { loadCodeHmacKey } from '../src/config.ts';
import {
  CODE_MAX_ATTEMPTS,
  CODE_TTL_MS,
  checkCode,
  generateCode,
  hashCode,
  type CodeRow,
} from '../src/accounts/verification-code.ts';

const KEY = Buffer.alloc(32, 7);
const OTHER_KEY = Buffer.alloc(32, 8);
const USER = '11111111-1111-4111-8111-111111111111';
const OTHER_USER = '22222222-2222-4222-8222-222222222222';
const T0 = new Date('2026-12-01T10:00:00.000Z');

function rowFor(code: string, overrides: Partial<CodeRow> = {}): CodeRow {
  return {
    userId: USER,
    purpose: 'email_verify',
    codeHash: hashCode(code, 'email_verify', USER, KEY),
    attempts: 0,
    maxAttempts: CODE_MAX_ATTEMPTS,
    expiresAt: new Date(T0.getTime() + CODE_TTL_MS),
    usedAt: null,
    ...overrides,
  };
}

test('generateCode always returns six digits', () => {
  for (let i = 0; i < 2000; i++) assert.match(generateCode(), /^\d{6}$/);
});

test('generateCode produces leading zeros and varying values', () => {
  const seen = new Set<string>();
  let leadingZero = false;
  for (let i = 0; i < 5000; i++) {
    const code = generateCode();
    seen.add(code);
    if (code.startsWith('0')) leadingZero = true;
  }
  assert.ok(leadingZero);
  assert.ok(seen.size > 1000);
});

test('hashCode returns 32 bytes and is deterministic', () => {
  const a = hashCode('123456', 'email_verify', USER, KEY);
  assert.equal(a.length, 32);
  assert.ok(a.equals(hashCode('123456', 'email_verify', USER, KEY)));
});

test('hashCode differs by key, purpose, user and code', () => {
  const base = hashCode('123456', 'email_verify', USER, KEY);
  assert.ok(!base.equals(hashCode('123456', 'email_verify', USER, OTHER_KEY)));
  assert.ok(!base.equals(hashCode('123456', 'password_reset', USER, KEY)));
  assert.ok(!base.equals(hashCode('123456', 'email_verify', OTHER_USER, KEY)));
  assert.ok(!base.equals(hashCode('123457', 'email_verify', USER, KEY)));
});

test('hashCode is not a plain SHA-256 of the code', () => {
  const plain = createHash('sha256').update('123456').digest();
  assert.ok(!plain.equals(hashCode('123456', 'email_verify', USER, KEY)));
});

test('checkCode accepts the right code', () => {
  assert.equal(checkCode(rowFor('048213'), '048213', T0, KEY), 'ok');
});

test('checkCode rejects a wrong code as invalid-code', () => {
  assert.equal(checkCode(rowFor('048213'), '048214', T0, KEY), 'invalid-code');
});

test('checkCode rejects a code that is not six digits', () => {
  const row = rowFor('048213');
  for (const input of ['', '04821', '0482130', 'abcdef', '04821a', ' 048213', '048213 ', '٠٤٨٢١٣', '0482\n13']) {
    assert.equal(checkCode(row, input, T0, KEY), 'invalid-code', JSON.stringify(input));
  }
});

test('checkCode rejects a used row even with the right code', () => {
  assert.equal(checkCode(rowFor('048213', { usedAt: T0 }), '048213', T0, KEY), 'invalid-code');
});

test('checkCode accepts one millisecond before the fifteen minute limit', () => {
  const now = new Date(T0.getTime() + CODE_TTL_MS - 1);
  assert.equal(checkCode(rowFor('048213'), '048213', now, KEY), 'ok');
});

test('checkCode expires the code at exactly fifteen minutes', () => {
  const now = new Date(T0.getTime() + CODE_TTL_MS);
  assert.equal(checkCode(rowFor('048213'), '048213', now, KEY), 'code-expired');
});

test('checkCode reports code-expired for a wrong code after the limit', () => {
  const now = new Date(T0.getTime() + CODE_TTL_MS + 1);
  assert.equal(checkCode(rowFor('048213'), '000000', now, KEY), 'code-expired');
});

test('checkCode still compares on the fifth attempt', () => {
  const row = rowFor('048213', { attempts: 4 });
  assert.equal(checkCode(row, '048213', T0, KEY), 'ok');
  assert.equal(checkCode(row, '000000', T0, KEY), 'invalid-code');
});

test('checkCode blocks after the fifth wrong attempt even with the right code', () => {
  const row = rowFor('048213', { attempts: 5 });
  assert.equal(checkCode(row, '048213', T0, KEY), 'code-blocked');
  assert.equal(checkCode(row, '000000', T0, KEY), 'code-blocked');
});

test('checkCode honours the row max_attempts', () => {
  assert.equal(checkCode(rowFor('048213', { attempts: 2, maxAttempts: 2 }), '048213', T0, KEY), 'code-blocked');
});

test('checkCode rejects the right code when the clock is an invalid date', () => {
  assert.equal(checkCode(rowFor('048213'), '048213', new Date(NaN), KEY), 'code-expired');
});

test('checkCode rejects the right code when the stored expiry is an invalid date', () => {
  const row = rowFor('048213', { expiresAt: new Date(NaN) });
  assert.equal(checkCode(row, '048213', T0, KEY), 'code-expired');
});

test('checkCode blocks when max attempts is not a number', () => {
  assert.equal(checkCode(rowFor('048213', { maxAttempts: NaN }), '048213', T0, KEY), 'code-blocked');
});

test('checkCode rejects a code issued for another purpose', () => {
  const resetRow = rowFor('048213', {
    purpose: 'password_reset',
    codeHash: hashCode('048213', 'password_reset', USER, KEY),
  });
  const forged = { ...resetRow, purpose: 'email_verify' as const };
  assert.equal(checkCode(forged, '048213', T0, KEY), 'invalid-code');
});

test('checkCode rejects a code issued for another user', () => {
  const row = rowFor('048213', { userId: OTHER_USER });
  assert.equal(checkCode(row, '048213', T0, KEY), 'invalid-code');
});

test('checkCode rejects when the server key differs', () => {
  assert.equal(checkCode(rowFor('048213'), '048213', T0, OTHER_KEY), 'invalid-code');
});

test('checkCode rejects a stored hash of the wrong length', () => {
  assert.equal(checkCode(rowFor('048213', { codeHash: Buffer.alloc(16) }), '048213', T0, KEY), 'invalid-code');
});

test('loadCodeHmacKey returns 32 bytes for 64 hex characters', () => {
  const key = loadCodeHmacKey({ CODE_HMAC_KEY: 'ab'.repeat(32) });
  assert.equal(key.length, 32);
  assert.equal(key[0], 0xab);
});

test('loadCodeHmacKey fails when the key is missing or blank', () => {
  assert.throws(() => loadCodeHmacKey({}), /CODE_HMAC_KEY/);
  assert.throws(() => loadCodeHmacKey({ CODE_HMAC_KEY: '   ' }), /CODE_HMAC_KEY/);
});

test('loadCodeHmacKey fails on wrong length or non-hex characters', () => {
  assert.throws(() => loadCodeHmacKey({ CODE_HMAC_KEY: 'ab'.repeat(16) }), /64 hex/);
  assert.throws(() => loadCodeHmacKey({ CODE_HMAC_KEY: 'ab'.repeat(33) }), /64 hex/);
  assert.throws(() => loadCodeHmacKey({ CODE_HMAC_KEY: 'zz'.repeat(32) }), /64 hex/);
});

test('loadCodeHmacKey does not echo the value in its error', () => {
  const bad = 'not-a-key-secret-value';
  assert.throws(
    () => loadCodeHmacKey({ CODE_HMAC_KEY: bad }),
    (error: Error) => !error.message.includes(bad),
  );
});
