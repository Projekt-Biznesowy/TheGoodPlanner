import { useRef, useState } from 'react';

/** A screen request. Returning `false` reports a failure the screen does not show at a field. */
export type RequestTask = () => Promise<boolean | void>;

/** Runs a request and resolves to whether it succeeded; a thrown error counts as a failure instead of rejecting. */
export async function settle(task: RequestTask): Promise<boolean> {
  try {
    return (await task()) !== false;
  } catch {
    return false;
  }
}

/**
 * Request state for a form: ignores taps while a request is running, exposes `busy` for the button
 * and `failed` so the screen can show a message instead of failing silently.
 */
export function useRequest() {
  const inFlight = useRef(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const run = async (task: RequestTask) => {
    if (inFlight.current) {
      return;
    }
    inFlight.current = true;
    setBusy(true);
    setFailed(false);
    const ok = await settle(task);
    inFlight.current = false;
    setBusy(false);
    setFailed(!ok);
  };

  return { busy, failed, run };
}
