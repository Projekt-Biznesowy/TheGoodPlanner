import type {
  ChangeNoticesService,
  ChangeNoticeSubmitError,
  SubmitChangeNoticeInput,
} from '@/services/change-notices-types';

export interface ChangeNoticesMockOptions {
  /** Simulated network delay, so the form can show its busy state. */
  delayMs?: number;
  /** Forces failures for matching calls; return true to use `error`, or a specific error code. */
  shouldFail?:
    | boolean
    | ((input: SubmitChangeNoticeInput, attempt: number) => boolean | ChangeNoticeSubmitError);
  /** Number of initial submit calls that fail before succeeding. */
  failNext?: number;
  /** Error code returned when `failNext` or a boolean `shouldFail` triggers failure. */
  error?: ChangeNoticeSubmitError;
}

/** In-memory change-notices mock. Succeeds by default for demos; supports deterministic failure simulation. */
export function createChangeNoticesMock({
  delayMs = 900,
  shouldFail = false,
  failNext = 0,
  error = 'unavailable',
}: ChangeNoticesMockOptions = {}): ChangeNoticesService {
  let remainingFailures = Number.isFinite(failNext) ? Math.max(0, Math.floor(failNext)) : 0;
  let attempt = 0;
  let nextId = 1;

  const wait = () =>
    delayMs > 0 ? new Promise<void>((resolve) => setTimeout(resolve, delayMs)) : Promise.resolve();

  return {
    async submit(input) {
      await wait();
      attempt += 1;

      if (remainingFailures > 0) {
        remainingFailures -= 1;
        return { ok: false, error };
      }

      const failure = typeof shouldFail === 'function' ? shouldFail(input, attempt) : shouldFail;
      if (failure) {
        return { ok: false, error: typeof failure === 'string' ? failure : error };
      }

      const id = `cn-${nextId}`;
      nextId += 1;
      return { ok: true, id };
    },
  };
}

export const changeNoticesService: ChangeNoticesService = createChangeNoticesMock();
