export interface AttemptLimiterOptions {
  now?: () => number;
  windowMs?: number;
  emailLimit?: number;
  ipLimit?: number;
  sweepIntervalMs?: number;
}

export type AttemptDecision = { allowed: true } | { allowed: false; retryAfterSeconds: number };

export interface AttemptLimiter {
  attempt(email: string, ip: string): AttemptDecision;
  release(email: string, ip: string): void;
  releaseIp(ip: string): void;
  reset(email: string): void;
  size(): number;
}

export const SIGN_IN_WINDOW_MS = 15 * 60 * 1000;
export const SIGN_IN_EMAIL_LIMIT = 5;
export const SIGN_IN_IP_LIMIT = 50;

export function createAttemptLimiter(options: AttemptLimiterOptions = {}): AttemptLimiter {
  const now = options.now ?? Date.now;
  const windowMs = options.windowMs ?? SIGN_IN_WINDOW_MS;
  const emailLimit = options.emailLimit ?? SIGN_IN_EMAIL_LIMIT;
  const ipLimit = options.ipLimit ?? SIGN_IN_IP_LIMIT;
  const sweepIntervalMs = options.sweepIntervalMs ?? 60_000;
  const emails = new Map<string, number[]>();
  const ips = new Map<string, number[]>();
  let nextSweep = now() + sweepIntervalMs;

  function live(map: Map<string, number[]>, key: string, at: number): number[] {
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
    for (const map of [emails, ips]) for (const key of [...map.keys()]) live(map, key, at);
  }

  function retryAfter(stamps: number[], at: number): number {
    return Math.max(1, Math.ceil((stamps[0]! + windowMs - at) / 1000));
  }

  function push(map: Map<string, number[]>, key: string, stamps: number[], at: number): void {
    map.set(key, [...stamps, at]);
  }

  function dropLast(map: Map<string, number[]>, key: string): void {
    const stamps = map.get(key);
    if (!stamps) return;
    if (stamps.length <= 1) map.delete(key);
    else map.set(key, stamps.slice(0, -1));
  }

  return {
    attempt(email, ip) {
      const at = now();
      sweep(at);
      const emailStamps = live(emails, email, at);
      const ipStamps = live(ips, ip, at);
      const waits: number[] = [];
      if (emailStamps.length >= emailLimit) waits.push(retryAfter(emailStamps, at));
      if (ipStamps.length >= ipLimit) waits.push(retryAfter(ipStamps, at));
      if (waits.length > 0) return { allowed: false, retryAfterSeconds: Math.max(...waits) };
      push(emails, email, emailStamps, at);
      push(ips, ip, ipStamps, at);
      return { allowed: true };
    },
    releaseIp(ip) {
      dropLast(ips, ip);
    },
    release(email, ip) {
      dropLast(emails, email);
      dropLast(ips, ip);
    },
    reset(email) {
      emails.delete(email);
    },
    size() {
      return emails.size + ips.size;
    },
  };
}
