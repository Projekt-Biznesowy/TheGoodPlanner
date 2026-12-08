export type ResendPurpose = 'email-verify' | 'password-reset';

export interface ResendLimiterOptions {
  now?: () => number;
  cooldownMs?: number;
  emailHourLimit?: number;
  emailDayLimit?: number;
  ipHourLimit?: number;
  resetIpHourLimit?: number;
  signUpIpHourLimit?: number;
  sweepIntervalMs?: number;
}

export type ResendOrigin = 'resend' | 'sign-up';

export type ResendDecision = { allowed: true } | { allowed: false; retryAfterSeconds: number };

export interface ResendLimiter {
  attempt(email: string, purpose: ResendPurpose, ip: string, origin?: ResendOrigin): ResendDecision;
  size(): number;
}

export const RESEND_COOLDOWN_SECONDS = 60;
export const RESEND_EMAIL_HOUR_LIMIT = 5;
export const RESEND_EMAIL_DAY_LIMIT = 10;
export const RESEND_IP_HOUR_LIMIT = 30;
export const RESET_IP_HOUR_LIMIT = 10;
export const SIGN_UP_IP_HOUR_LIMIT = 200;

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

export function createResendLimiter(options: ResendLimiterOptions = {}): ResendLimiter {
  const now = options.now ?? Date.now;
  const cooldownMs = options.cooldownMs ?? RESEND_COOLDOWN_SECONDS * 1000;
  const emailHourLimit = options.emailHourLimit ?? RESEND_EMAIL_HOUR_LIMIT;
  const emailDayLimit = options.emailDayLimit ?? RESEND_EMAIL_DAY_LIMIT;
  const ipHourLimit = options.ipHourLimit ?? RESEND_IP_HOUR_LIMIT;
  const resetIpHourLimit = options.resetIpHourLimit ?? RESET_IP_HOUR_LIMIT;
  const signUpIpHourLimit = options.signUpIpHourLimit ?? SIGN_UP_IP_HOUR_LIMIT;
  const sweepIntervalMs = options.sweepIntervalMs ?? 60_000;
  const lastByKey = new Map<string, number>();
  const emailHour = new Map<string, number[]>();
  const emailDay = new Map<string, number[]>();
  const ipHour = new Map<string, number[]>();
  let nextSweep = now() + sweepIntervalMs;

  function live(map: Map<string, number[]>, key: string, windowMs: number, at: number): number[] {
    const stamps = map.get(key);
    if (!stamps) return [];
    const fresh = stamps.filter((stamp) => at - stamp < windowMs);
    if (fresh.length === 0) map.delete(key);
    else if (fresh.length !== stamps.length) map.set(key, fresh);
    return fresh;
  }

  function sweep(at: number): void {
    if (at < nextSweep) return;
    nextSweep = at + sweepIntervalMs;
    for (const [key, last] of [...lastByKey]) if (at - last >= cooldownMs) lastByKey.delete(key);
    for (const [map, windowMs] of [
      [emailHour, HOUR_MS],
      [emailDay, DAY_MS],
      [ipHour, HOUR_MS],
    ] as const) {
      for (const key of [...map.keys()]) live(map, key, windowMs, at);
    }
  }

  function wait(oldest: number, windowMs: number, at: number): number {
    return Math.max(1, Math.ceil((oldest + windowMs - at) / 1000));
  }

  function push(map: Map<string, number[]>, key: string, stamps: number[], at: number): void {
    map.set(key, [...stamps, at]);
  }

  return {
    attempt(email, purpose, ip, origin = 'resend') {
      const at = now();
      sweep(at);
      const cooldownKey = `${purpose}\n${email}`;
      const hourStamps = live(emailHour, email, HOUR_MS, at);
      const dayKey = `${purpose}\n${email}`;
      const dayStamps = live(emailDay, dayKey, DAY_MS, at);
      const ipClass = origin === 'sign-up' ? 'sign-up' : purpose === 'password-reset' ? 'reset' : 'resend';
      const ipKey = `${ipClass}\n${ip}`;
      const ipLimit =
        ipClass === 'sign-up' ? signUpIpHourLimit : ipClass === 'reset' ? resetIpHourLimit : ipHourLimit;
      const ipStamps = live(ipHour, ipKey, HOUR_MS, at);
      const last = lastByKey.get(cooldownKey);
      const waits: number[] = [];
      if (last !== undefined && at - last < cooldownMs) waits.push(wait(last, cooldownMs, at));
      if (hourStamps.length >= emailHourLimit) waits.push(wait(hourStamps[0]!, HOUR_MS, at));
      if (dayStamps.length >= emailDayLimit) {
        waits.push(wait(dayStamps[0]!, DAY_MS, at));
      }
      if (ipStamps.length >= ipLimit) waits.push(wait(ipStamps[0]!, HOUR_MS, at));
      if (waits.length > 0) return { allowed: false, retryAfterSeconds: Math.max(...waits) };
      lastByKey.set(cooldownKey, at);
      push(emailHour, email, hourStamps, at);
      push(emailDay, dayKey, dayStamps, at);
      push(ipHour, ipKey, ipStamps, at);
      return { allowed: true };
    },
    size() {
      return lastByKey.size + emailHour.size + emailDay.size + ipHour.size;
    },
  };
}
