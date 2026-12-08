export interface DispatchTracker {
  run(job: () => Promise<void>): boolean;
  settled(): Promise<void>;
}

export function createDispatchTracker({ maxPending = 4 }: { maxPending?: number } = {}): DispatchTracker {
  const pending = new Set<Promise<void>>();
  return {
    run(job) {
      if (pending.size >= maxPending) return false;
      const task: Promise<void> = Promise.resolve()
        .then(job)
        .catch(() => {})
        .finally(() => {
          pending.delete(task);
        });
      pending.add(task);
      return true;
    },
    async settled() {
      while (pending.size > 0) await Promise.all([...pending]);
    },
  };
}
