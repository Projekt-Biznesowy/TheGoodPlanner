import { createContext, type ReactNode, useContext, useMemo, useState } from 'react';

import { SCHEDULE_DAYS, type ScheduleDay } from '@/data/mock-schedule';
import { applyChange, type ChangeNotice } from '@/data/schedule-changes';

interface ScheduleValue {
  days: ScheduleDay[];
  applyChange: (notice: ChangeNotice) => void;
}

const ScheduleContext = createContext<ScheduleValue | null>(null);

/** In-memory mock plan shared by the student plan and the lecturer's change form. */
export function ScheduleProvider({ children }: { children: ReactNode }) {
  const [days, setDays] = useState<ScheduleDay[]>(SCHEDULE_DAYS);

  const value = useMemo<ScheduleValue>(
    () => ({
      days,
      applyChange: (notice) => setDays((current) => applyChange(current, notice)),
    }),
    [days],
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
