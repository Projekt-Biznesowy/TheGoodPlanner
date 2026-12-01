import { useCallback, useEffect, useState } from 'react';

/** Computes the future epoch timestamp (ms) for a countdown duration in seconds, or null when inactive. */
export function countdownTargetFromSeconds(seconds: number, nowMs = Date.now()): number | null {
  if (!Number.isFinite(seconds) || seconds <= 0) {
    return null;
  }
  return nowMs + Math.ceil(seconds) * 1000;
}

/** Returns remaining whole seconds (rounded up, minimum 0) until `targetAtMs`. */
export function remainingCountdownSeconds(targetAtMs: number | null, nowMs = Date.now()): number {
  if (targetAtMs === null) {
    return 0;
  }
  const diff = targetAtMs - nowMs;
  return diff > 0 ? Math.ceil(diff / 1000) : 0;
}

export interface CountdownState {
  secondsLeft: number;
  isActive: boolean;
  start: (seconds: number) => void;
  reset: () => void;
}

/**
 * Tracks a resend cooldown in seconds using an epoch deadline so timer drift or app backgrounding
 * does not stall the countdown.
 */
export function useCountdown(initialSeconds = 0, now: () => number = Date.now): CountdownState {
  const [targetAtMs, setTargetAtMs] = useState<number | null>(() =>
    countdownTargetFromSeconds(initialSeconds, now()),
  );
  const [secondsLeft, setSecondsLeft] = useState<number>(() =>
    initialSeconds > 0 && Number.isFinite(initialSeconds) ? Math.ceil(initialSeconds) : 0,
  );

  useEffect(() => {
    if (targetAtMs === null) {
      return;
    }

    const tick = () => {
      const next = remainingCountdownSeconds(targetAtMs, now());
      setSecondsLeft((current) => (current === next ? current : next));
      if (next <= 0) {
        setTargetAtMs(null);
      }
    };

    const interval = setInterval(tick, 250);
    return () => clearInterval(interval);
  }, [targetAtMs, now]);

  const start = useCallback(
    (seconds: number) => {
      const currentNow = now();
      const nextTarget = countdownTargetFromSeconds(seconds, currentNow);
      setTargetAtMs(nextTarget);
      setSecondsLeft(remainingCountdownSeconds(nextTarget, currentNow));
    },
    [now],
  );

  const reset = useCallback(() => {
    setTargetAtMs(null);
    setSecondsLeft(0);
  }, []);

  return {
    secondsLeft,
    isActive: secondsLeft > 0,
    start,
    reset,
  };
}
