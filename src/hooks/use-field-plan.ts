import { useEffect, useState } from 'react';

import { buildFieldPlan } from '@/data/field-plan';
import { type FieldClass, fieldPlanService } from '@/services/field-plan';
import { usePlanRepository } from '@/state/plan-repository';

export type FieldPlanStatus = 'loading' | 'ready' | 'error';

/** The whole field plan: the student's live plan plus the classes of other groups from the service. */
export function useFieldPlan() {
  const { officialDays } = usePlanRepository();
  const [status, setStatus] = useState<FieldPlanStatus>('loading');
  const [others, setOthers] = useState<FieldClass[]>([]);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    fieldPlanService
      .listClasses()
      .then((result) => {
        if (!active) {
          return;
        }
        if (result.ok) {
          setOthers(result.classes);
          setStatus('ready');
        } else {
          setStatus('error');
        }
      })
      .catch(() => {
        if (active) {
          setStatus('error');
        }
      });
    return () => {
      active = false;
    };
  }, [attempt]);

  const reload = () => {
    setStatus('loading');
    setAttempt((current) => current + 1);
  };

  return { status, classes: buildFieldPlan(officialDays, others), reload };
}
