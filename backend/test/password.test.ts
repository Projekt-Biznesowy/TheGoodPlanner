import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ARGON2_PARAMS, hashPassword, verifyPassword } from '../src/accounts/password.ts';

const PASSWORD = 'correct horse battery staple';

test('hashPassword returns an argon2id encoded string', async () => {
  const hash = await hashPassword(PASSWORD);
  assert.ok(hash.startsWith('$argon2id$'));
});

test('hashPassword output does not contain the password', async () => {
  const hash = await hashPassword(PASSWORD);
  assert.ok(!hash.includes(PASSWORD));
});

test('hashPassword gives different hashes for the same password', async () => {
  const [a, b] = await Promise.all([hashPassword(PASSWORD), hashPassword(PASSWORD)]);
  assert.notEqual(a, b);
});

test('hashPassword encodes the configured memory, iterations and parallelism', async () => {
  const hash = await hashPassword(PASSWORD);
  const { memoryCost, timeCost, parallelism } = ARGON2_PARAMS;
  assert.ok(hash.includes(`m=${memoryCost},t=${timeCost},p=${parallelism}`));
});

test('verifyPassword accepts the right password', async () => {
  const hash = await hashPassword(PASSWORD);
  assert.equal(await verifyPassword({ storedHash: hash, password: PASSWORD }), true);
});

test('verifyPassword rejects a wrong password', async () => {
  const hash = await hashPassword(PASSWORD);
  assert.equal(await verifyPassword({ storedHash: hash, password: 'wrong password' }), false);
});

test('verifyPassword returns false for a malformed hash', async () => {
  assert.equal(await verifyPassword({ storedHash: 'not-a-hash', password: PASSWORD }), false);
});

test('verifyPassword returns false for an empty hash', async () => {
  assert.equal(await verifyPassword({ storedHash: '', password: PASSWORD }), false);
});
