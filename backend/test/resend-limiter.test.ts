import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createResendLimiter } from '../src/accounts/resend-limiter.ts';

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;

function setup(
  options: { emailHourLimit?: number; emailDayLimit?: number; ipHourLimit?: number; resetIpHourLimit?: number; signUpIpHourLimit?: number } = {},
) {
  let time = 10_000_000;
  const limiter = createResendLimiter({ now: () => time, ...options });
  return { limiter, advance: (ms: number) => (time += ms) };
}

test('the first request for an address is allowed', () => {
  const { limiter } = setup();
  assert.deepEqual(limiter.attempt('a@x', 'email-verify', '1.1.1.1'), { allowed: true });
});

test('a second request after 59 seconds is refused with the seconds left', () => {
  const { limiter, advance } = setup();
  limiter.attempt('a@x', 'email-verify', '1.1.1.1');
  advance(59 * SECOND);
  assert.deepEqual(limiter.attempt('a@x', 'email-verify', '1.1.1.1'), { allowed: false, retryAfterSeconds: 1 });
});

test('a second request after 61 seconds is allowed', () => {
  const { limiter, advance } = setup();
  limiter.attempt('a@x', 'email-verify', '1.1.1.1');
  advance(61 * SECOND);
  assert.deepEqual(limiter.attempt('a@x', 'email-verify', '1.1.1.1'), { allowed: true });
});

test('a refused request does not extend the cooldown', () => {
  const { limiter, advance } = setup();
  limiter.attempt('a@x', 'email-verify', '1.1.1.1');
  advance(30 * SECOND);
  limiter.attempt('a@x', 'email-verify', '1.1.1.1');
  advance(31 * SECOND);
  assert.equal(limiter.attempt('a@x', 'email-verify', '1.1.1.1').allowed, true);
});

test('the cooldown is kept per address', () => {
  const { limiter } = setup();
  limiter.attempt('a@x', 'email-verify', '1.1.1.1');
  assert.equal(limiter.attempt('b@x', 'email-verify', '1.1.1.1').allowed, true);
});

test('the cooldown is kept per purpose', () => {
  const { limiter } = setup();
  limiter.attempt('a@x', 'email-verify', '1.1.1.1');
  assert.equal(limiter.attempt('a@x', 'password-reset', '1.1.1.1').allowed, true);
});

test('the sixth request for one address within an hour is refused', () => {
  const { limiter, advance } = setup();
  for (let i = 0; i < 5; i++) {
    assert.equal(limiter.attempt('a@x', 'email-verify', '1.1.1.1').allowed, true);
    advance(61 * SECOND);
  }
  assert.deepEqual(limiter.attempt('a@x', 'email-verify', '1.1.1.1'), {
    allowed: false,
    retryAfterSeconds: Math.ceil((HOUR - 5 * 61 * SECOND) / SECOND),
  });
});

test('the hourly cap counts both purposes for one address', () => {
  const { limiter, advance } = setup({ emailHourLimit: 2 });
  limiter.attempt('a@x', 'email-verify', '1.1.1.1');
  limiter.attempt('a@x', 'password-reset', '1.1.1.1');
  advance(2 * MINUTE);
  assert.equal(limiter.attempt('a@x', 'password-reset', '1.1.1.1').allowed, false);
});

test('the hourly cap clears when the oldest request leaves the hour', () => {
  const { limiter, advance } = setup({ emailHourLimit: 2 });
  limiter.attempt('a@x', 'email-verify', '1.1.1.1');
  advance(2 * MINUTE);
  limiter.attempt('a@x', 'email-verify', '1.1.1.1');
  advance(2 * MINUTE);
  assert.equal(limiter.attempt('a@x', 'email-verify', '1.1.1.1').allowed, false);
  advance(HOUR - 4 * MINUTE + SECOND);
  assert.equal(limiter.attempt('a@x', 'email-verify', '1.1.1.1').allowed, true);
});

test('the eleventh email-verify request for one address within a day is refused although each hour stays under its cap', () => {
  const { limiter, advance } = setup();
  for (let i = 0; i < 10; i++) {
    assert.equal(limiter.attempt('a@x', 'email-verify', `10.0.0.${i}`).allowed, true, `request ${i + 1}`);
    advance(13 * MINUTE);
  }
  assert.equal(limiter.attempt('a@x', 'email-verify', '10.0.0.99').allowed, false);
});

test('the daily cap clears after 24 hours', () => {
  const { limiter, advance } = setup({ emailDayLimit: 2 });
  limiter.attempt('a@x', 'email-verify', '1.1.1.1');
  advance(2 * MINUTE);
  limiter.attempt('a@x', 'email-verify', '1.1.1.1');
  advance(2 * MINUTE);
  assert.deepEqual(limiter.attempt('a@x', 'email-verify', '1.1.1.1'), {
    allowed: false,
    retryAfterSeconds: 24 * 3600 - 4 * 60,
  });
  advance(24 * HOUR);
  assert.equal(limiter.attempt('a@x', 'email-verify', '1.1.1.1').allowed, true);
});

test('the daily cap also applies to password-reset requests', () => {
  const { limiter, advance } = setup({ emailDayLimit: 1, emailHourLimit: 100 });
  assert.equal(limiter.attempt('a@x', 'password-reset', '1.1.1.1').allowed, true);
  advance(2 * MINUTE);
  assert.equal(limiter.attempt('a@x', 'password-reset', '1.1.1.1').allowed, false);
});

test('the thirty-first request from one IP within an hour is refused for any address', () => {
  const { limiter, advance } = setup();
  for (let i = 0; i < 30; i++) {
    assert.equal(limiter.attempt(`user${i}@x`, 'email-verify', '9.9.9.9').allowed, true);
    advance(SECOND);
  }
  assert.equal(limiter.attempt('other@x', 'email-verify', '9.9.9.9').allowed, false);
  assert.equal(limiter.attempt('other@x', 'email-verify', '8.8.8.8').allowed, true);
});

test('the thirty-first sign-up from one IP within an hour is allowed for a new address', () => {
  const { limiter, advance } = setup();
  for (let i = 0; i < 31; i++) {
    assert.equal(limiter.attempt(`user${i}@x`, 'email-verify', '9.9.9.9', 'sign-up').allowed, true, `sign-up ${i + 1}`);
    advance(SECOND);
  }
});

test('a sign-up beyond the configured sign-up IP limit is refused', () => {
  const { limiter, advance } = setup({ signUpIpHourLimit: 3 });
  for (let i = 0; i < 3; i++) {
    assert.equal(limiter.attempt(`user${i}@x`, 'email-verify', '9.9.9.9', 'sign-up').allowed, true);
    advance(SECOND);
  }
  assert.deepEqual(limiter.attempt('other@x', 'email-verify', '9.9.9.9', 'sign-up'), {
    allowed: false,
    retryAfterSeconds: 3597,
  });
});

test('sign-ups do not use up the resend allowance of the same IP', () => {
  const { limiter } = setup({ ipHourLimit: 1, signUpIpHourLimit: 5 });
  limiter.attempt('a@x', 'email-verify', '9.9.9.9', 'sign-up');
  assert.equal(limiter.attempt('b@x', 'email-verify', '9.9.9.9').allowed, true);
});

test('a sign-up shares the per-address cooldown with a resend', () => {
  const { limiter } = setup();
  limiter.attempt('a@x', 'email-verify', '1.1.1.1', 'sign-up');
  assert.deepEqual(limiter.attempt('a@x', 'email-verify', '2.2.2.2'), { allowed: false, retryAfterSeconds: 60 });
});

test('a refused request is not counted against the hourly caps', () => {
  const { limiter, advance } = setup({ emailHourLimit: 2 });
  limiter.attempt('a@x', 'email-verify', '1.1.1.1');
  for (let i = 0; i < 20; i++) limiter.attempt('a@x', 'email-verify', '1.1.1.1');
  advance(2 * MINUTE);
  assert.equal(limiter.attempt('a@x', 'email-verify', '1.1.1.1').allowed, true);
});

test('the retry time is the longest wait among the limits that refuse', () => {
  const { limiter, advance } = setup({ ipHourLimit: 1 });
  limiter.attempt('a@x', 'email-verify', '1.1.1.1');
  advance(10 * SECOND);
  assert.deepEqual(limiter.attempt('a@x', 'email-verify', '1.1.1.1'), {
    allowed: false,
    retryAfterSeconds: 3590,
  });
});

test('expired keys are swept and the store does not grow', () => {
  const { limiter, advance } = setup();
  for (let i = 0; i < 20; i++) limiter.attempt(`user${i}@x`, 'email-verify', `10.0.0.${i}`);
  assert.ok(limiter.size() > 0);
  advance(25 * HOUR);
  limiter.attempt('late@x', 'email-verify', '7.7.7.7');
  assert.equal(limiter.size(), 4);
});

test('the eleventh password-reset request for one address within 24 hours is refused', () => {
  const { limiter, advance } = setup({ emailHourLimit: 100 });
  for (let i = 0; i < 10; i++) {
    assert.equal(limiter.attempt('a@x', 'password-reset', '1.1.1.1').allowed, true);
    advance(5 * 60 * 1000);
  }
  const refused = limiter.attempt('a@x', 'password-reset', '1.1.1.1');
  assert.equal(refused.allowed, false);
});

test('the daily password-reset cap lifts when the oldest request is 24 hours old', () => {
  const { limiter, advance } = setup({ emailHourLimit: 100 });
  for (let i = 0; i < 10; i++) {
    limiter.attempt('a@x', 'password-reset', '1.1.1.1');
    advance(60 * 1000);
  }
  advance(24 * HOUR - 10 * 60 * 1000);
  assert.equal(limiter.attempt('a@x', 'password-reset', '1.1.1.1').allowed, true);
});

test('the daily password-reset cap is counted apart from the email-verify one', () => {
  const { limiter, advance } = setup({ emailHourLimit: 100 });
  for (let i = 0; i < 10; i++) {
    limiter.attempt('a@x', 'email-verify', '1.1.1.1');
    advance(MINUTE);
  }
  assert.equal(limiter.attempt('a@x', 'email-verify', '1.1.1.1').allowed, false);
  assert.equal(limiter.attempt('a@x', 'password-reset', '1.1.1.1').allowed, true);
});

test('the daily password-reset cap is kept per address', () => {
  const { limiter, advance } = setup({ emailHourLimit: 100, resetIpHourLimit: 100 });
  for (let i = 0; i < 10; i++) {
    limiter.attempt('a@x', 'password-reset', '1.1.1.1');
    advance(MINUTE);
  }
  assert.equal(limiter.attempt('b@x', 'password-reset', '1.1.1.1').allowed, true);
});

test('the eleventh password-reset request from one address in an hour is refused by the reset ip cap', () => {
  const { limiter } = setup({ emailHourLimit: 100, emailDayLimit: 100, resetIpHourLimit: 10 });
  for (let i = 0; i < 10; i++) {
    assert.equal(limiter.attempt(`u${i}@x`, 'password-reset', '1.1.1.1').allowed, true);
  }
  const refused = limiter.attempt('u10@x', 'password-reset', '1.1.1.1');
  assert.equal(refused.allowed, false);
});

test('thirty email-verify requests from one ip leave password-reset from that ip allowed', () => {
  const { limiter } = setup({ emailHourLimit: 100, emailDayLimit: 100 });
  for (let i = 0; i < 30; i++) {
    assert.equal(limiter.attempt(`u${i}@x`, 'email-verify', '1.1.1.1').allowed, true);
  }
  assert.equal(limiter.attempt('v@x', 'password-reset', '1.1.1.1').allowed, true);
});

test('the reset ip cap defaults to 10 per hour and is counted apart from the resend ip cap', () => {
  const { limiter } = setup({ emailHourLimit: 100, emailDayLimit: 100 });
  for (let i = 0; i < 10; i++) limiter.attempt(`u${i}@x`, 'password-reset', '1.1.1.1');
  assert.equal(limiter.attempt('v@x', 'password-reset', '1.1.1.1').allowed, false);
  assert.equal(limiter.attempt('v@x', 'email-verify', '1.1.1.1').allowed, true);
  assert.equal(limiter.attempt('v@x', 'password-reset', '2.2.2.2').allowed, true);
});
