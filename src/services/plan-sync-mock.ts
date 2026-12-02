import type { PlanSyncResult, PlanSyncService } from '@/services/plan-sync-types';

/** Demo plan states: `EXPO_PUBLIC_PLAN_SCENARIO=error npx expo start` shows the refresh error, and so on. */
export type PlanSyncScenario = 'ready' | 'loading' | 'first-offline' | 'error';

const SCENARIOS: readonly PlanSyncScenario[] = ['ready', 'loading', 'first-offline', 'error'];

export function scenarioFromEnv(value: string | undefined): PlanSyncScenario {
  return SCENARIOS.find((scenario) => scenario === value) ?? 'ready';
}

interface PlanSyncMockOptions {
  scenario?: PlanSyncScenario;
  delayMs?: number;
  now?: () => Date;
}

export function createPlanSyncMock({
  scenario = 'ready',
  delayMs = 400,
  now = () => new Date(),
}: PlanSyncMockOptions = {}): PlanSyncService {
  const wait = () => (delayMs > 0 ? new Promise<void>((resolve) => setTimeout(resolve, delayMs)) : Promise.resolve());
  // The plan stored on the device in the error scenario: this morning, as in the prototype ("8:02").
  const storedEarlier = () => {
    const time = now();
    return new Date(time.getFullYear(), time.getMonth(), time.getDate(), 8, 2).toISOString();
  };

  return {
    async refresh(): Promise<PlanSyncResult> {
      if (scenario === 'loading') {
        return new Promise<PlanSyncResult>(() => {});
      }
      await wait();
      if (scenario === 'first-offline') {
        return { ok: false, savedAt: null };
      }
      if (scenario === 'error') {
        return { ok: false, savedAt: storedEarlier() };
      }
      return { ok: true, savedAt: now().toISOString() };
    },
  };
}

export const planSyncService = createPlanSyncMock({ scenario: scenarioFromEnv(process.env.EXPO_PUBLIC_PLAN_SCENARIO) });
