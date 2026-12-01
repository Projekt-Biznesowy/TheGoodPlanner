import { createContext, type ReactNode, useContext, useEffect, useMemo, useReducer } from 'react';
import { AppState } from 'react-native';

import { type LivePlan, type LivePlanAction, startLivePlan, updateLivePlan } from '@/data/live-plan';
import { SCHEDULE_DAYS, type ScheduleDay } from '@/data/mock-schedule';
import { WINTER_SEMESTER_2026 } from '@/data/mock-semester';
import type { ChangeNotice } from '@/data/schedule-changes';
import { localIsoDate } from '@/data/semester';

interface ScheduleValue {
  /** The live week: the current calendar week, where lecturers' changes land. */
  days: ScheduleDay[];
  /** The series every week repeats, with lecturers' whole-series changes. */
  series: ScheduleDay[];
  /** Monday of the live week. */
  weekMonday: string;
  applyChange: (notice: ChangeNotice) => void;
  setTeamsUrl: (classId: string, url: string) => void;
}

const ScheduleContext = createContext<ScheduleValue | null>(null);

function reducer(state: LivePlan, action: LivePlanAction): LivePlan {
  return updateLivePlan(state, action, WINTER_SEMESTER_2026);
}

/** In-memory mock plan shared by the student plan and lecturer screens. */
export function ScheduleProvider({ children }: { children: ReactNode }) {
  const [plan, dispatch] = useReducer(reducer, undefined, () =>
    startLivePlan(WINTER_SEMESTER_2026, SCHEDULE_DAYS, localIsoDate(new Date())),
  );

  // An app resumed from the background (or a browser tab shown again) moves to the new week.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        dispatch({ type: 'resume', today: localIsoDate(new Date()) });
      }
    });
    return () => subscription.remove();
  }, []);

  const value = useMemo<ScheduleValue>(
    () => ({
      days: plan.days,
      series: plan.series,
      weekMonday: plan.weekMonday,
      applyChange: (notice) => dispatch({ type: 'change', notice }),
      setTeamsUrl: (classId, url) => dispatch({ type: 'teams', classId, url }),
    }),
    [plan],
  );

  return <ScheduleContext.Provider value={value}>{children}</ScheduleContext.Provider>;
}

export function useSchedule(): ScheduleValue {
  const value = useContext(ScheduleContext);
  if (!value) {
    throw new Error('useSchedule must be used inside ScheduleProvider');
  }
  return value;
}
