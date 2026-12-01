import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createAttemptLimiter } from '../src/accounts/attempt-limiter.ts';

const MINUTE = 60_000;

function setup(options: { emailLimit?: number; ipLimit?: number } = {}) {
  let time = 1_000_000;
  const limiter = createAttemptLimiter({ now: () => time, ...options });
  return { limiter, advance: (ms: number) => (time += ms) };
}

test('attempts up to the e-mail limit are allowed and the next one is blocked', () => {
  const { limiter } = setup();
  for (let i = 0; i < 5; i++) assert.deepEqual(limiter.attempt('a@x', `10.0.0.${i}`), { allowed: true });
  assert.equal(limiter.attempt('a@x', '10.0.0.9').allowed, false);
});

test('a block expires when the window has passed', () => {
  const { limiter, advance } = setup();
  for (let i = 0; i < 5; i++) limiter.attempt('a@x', '1.1.1.1');
  assert.equal(limiter.attempt('a@x', '1.1.1.1').allowed, false);
  advance(15 * MINUTE);
  assert.equal(limiter.attempt('a@x', '1.1.1.1').allowed, true);
});

test('failures leave the window one by one', () => {
  const { limiter, advance } = setup({ ipLimit: 100 });
  limiter.attempt('a@x', 'ip');
  advance(10 * MINUTE);
  for (let i = 0; i < 4; i++) limiter.attempt('a@x', 'ip');
  assert.equal(limiter.attempt('a@x', 'ip').allowed, false);
  advance(5 * MINUTE);
  assert.equal(limiter.attempt('a@x', 'ip').allowed, true);
});

test('retry after counts the seconds until the oldest failure expires', () => {
  const { limiter, advance } = setup();
  for (let i = 0; i < 5; i++) limiter.attempt('a@x', 'ip');
  advance(5 * MINUTE);
  assert.deepEqual(limiter.attempt('a@x', 'ip'), { allowed: false, retryAfterSeconds: 600 });
});

test('blocked attempts do not extend the block', () => {
  const { limiter, advance } = setup();
  for (let i = 0; i < 5; i++) limiter.attempt('a@x', 'ip');
  advance(14 * MINUTE);
  for (let i = 0; i < 10; i++) limiter.attempt('a@x', 'ip');
  advance(MINUTE);
  assert.equal(limiter.attempt('a@x', 'ip').allowed, true);
});

test('different e-mails are counted independently', () => {
  const { limiter } = setup();
  for (let i = 0; i < 5; i++) limiter.attempt('a@x', `ip${i}`);
  assert.equal(limiter.attempt('a@x', 'ip9').allowed, false);
  assert.equal(limiter.attempt('b@x', 'ip9').allowed, true);
});

test('an ip over its limit is blocked for every e-mail', () => {
  const { limiter } = setup({ ipLimit: 3 });
  for (let i = 0; i < 3; i++) limiter.attempt(`user${i}@x`, 'shared');
  assert.equal(limiter.attempt('fresh@x', 'shared').allowed, false);
  assert.equal(limiter.attempt('fresh@x', 'other').allowed, true);
});

test('reset clears the e-mail counter and leaves the ip counter', () => {
  const { limiter } = setup({ ipLimit: 3 });
  for (let i = 0; i < 3; i++) limiter.attempt('a@x', 'ip');
  limiter.reset('a@x');
  assert.equal(limiter.attempt('a@x', 'ip').allowed, false);
  assert.equal(limiter.attempt('a@x', 'other').allowed, true);
});

test('release gives back one slot on both counters', () => {
  const { limiter } = setup({ emailLimit: 2, ipLimit: 2 });
  limiter.attempt('a@x', 'ip');
  limiter.attempt('a@x', 'ip');
  limiter.release('a@x', 'ip');
  assert.equal(limiter.attempt('a@x', 'ip').allowed, true);
  assert.equal(limiter.attempt('a@x', 'ip').allowed, false);
});

test('release ip gives back a slot only on the ip counter', () => {
  const { limiter } = setup({ emailLimit: 1, ipLimit: 1 });
  limiter.attempt('a@x', 'ip');
  limiter.releaseIp('ip');
  assert.equal(limiter.attempt('b@x', 'ip').allowed, true);
  assert.equal(limiter.attempt('a@x', 'other').allowed, false);
});

test('release of an unknown key does nothing', () => {
  const { limiter } = setup();
  limiter.release('nobody@x', 'nowhere');
  limiter.releaseIp('nowhere');
  assert.equal(limiter.size(), 0);
});

test('expired keys are pruned so memory does not grow', () => {
  const { limiter, advance } = setup();
  for (let i = 0; i < 1000; i++) limiter.attempt(`user${i}@x`, `ip${i}`);
  assert.equal(limiter.size(), 2000);
  advance(16 * MINUTE);
  limiter.attempt('late@x', 'late');
  assert.equal(limiter.size(), 2);
});

test('a key never holds more timestamps than its limit', () => {
  const { limiter, advance } = setup();
  for (let i = 0; i < 1000; i++) limiter.attempt('a@x', 'ip');
  advance(15 * MINUTE);
  assert.equal(limiter.attempt('a@x', 'ip').allowed, true);
  for (let i = 0; i < 4; i++) limiter.attempt('a@x', 'ip');
  assert.equal(limiter.attempt('a@x', 'ip').allowed, false);
});
