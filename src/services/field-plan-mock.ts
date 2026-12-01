import { OTHER_GROUP_CLASSES } from '@/data/mock-field-plan';
import type { FieldPlanService } from '@/services/field-plan-types';

interface FieldPlanMockOptions {
  /** Simulated network delay, so the browser can show its loading state. */
  delayMs?: number;
}

/** Field plan service on demo data: the classes of other groups. */
export function createFieldPlanMock({ delayMs = 300 }: FieldPlanMockOptions = {}): FieldPlanService {
  const wait = () => (delayMs > 0 ? new Promise<void>((resolve) => setTimeout(resolve, delayMs)) : Promise.resolve());

  return {
    async listClasses() {
      await wait();
      return { ok: true, classes: OTHER_GROUP_CLASSES.map((item) => ({ ...item, deanGroups: [...item.deanGroups] })) };
    },
  };
}

export const fieldPlanService = createFieldPlanMock();
