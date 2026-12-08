import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createMemorySessionStore } from './support/memory-session-store.ts';

test('an issued token resolves to its user id', async () => {
  const store = createMemorySessionStore();
  const token = (await store.issue('user-1', { passwordHash: 'h' }))!;
  assert.equal(await store.resolve(token), 'user-1');
});

test('a revoked token no longer resolves', async () => {
  const store = createMemorySessionStore();
  const token = (await store.issue('user-1', { passwordHash: 'h' }))!;
  await store.revoke(token);
  assert.equal(await store.resolve(token), undefined);
});

test('an unknown token does not resolve', async () => {
  const store = createMemorySessionStore();
  assert.equal(await store.resolve('never-issued'), undefined);
});

test('two issues for the same user give different tokens', async () => {
  const store = createMemorySessionStore();
  const first = (await store.issue('user-1', { passwordHash: 'h' }))!;
  const second = (await store.issue('user-1', { passwordHash: 'h' }))!;
  assert.notEqual(first, second);
});

test('revoking one token keeps the other session of the same user', async () => {
  const store = createMemorySessionStore();
  const first = (await store.issue('user-1', { passwordHash: 'h' }))!;
  const second = (await store.issue('user-1', { passwordHash: 'h' }))!;
  await store.revoke(first);
  assert.equal(await store.resolve(second), 'user-1');
});

test('revoking all sessions of a user keeps the sessions of other users', async () => {
  const store = createMemorySessionStore();
  const first = (await store.issue('user-1', { passwordHash: 'h' }))!;
  const second = (await store.issue('user-1', { passwordHash: 'h' }))!;
  const other = (await store.issue('user-2', { passwordHash: 'h' }))!;
  await store.revokeAll('user-1');
  assert.equal(await store.resolve(first), undefined);
  assert.equal(await store.resolve(second), undefined);
  assert.equal(await store.resolve(other), 'user-2');
});

test('revoking an unknown token does not throw', async () => {
  const store = createMemorySessionStore();
  await assert.doesNotReject(store.revoke('never-issued'));
});
