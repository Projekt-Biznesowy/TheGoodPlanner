import { createContext, type ReactNode, useContext, useMemo, useState } from 'react';

import { SCHEDULE_DAYS, type ScheduleDay } from '@/data/mock-schedule';
import { applyChange, type ChangeNotice, setTeamsUrl } from '@/data/schedule-changes';

interface ScheduleValue {
  days: ScheduleDay[];
  applyChange: (notice: ChangeNotice) => void;
  setTeamsUrl: (classId: string, url: string) => void;
}

const ScheduleContext = createContext<ScheduleValue | null>(null);

/** In-memory mock plan shared by the student plan and lecturer screens. */
export function ScheduleProvider({ children }: { children: ReactNode }) {
  const [days, setDays] = useState<ScheduleDay[]>(SCHEDULE_DAYS);

  const value = useMemo<ScheduleValue>(
    () => ({
      days,
      applyChange: (notice) => setDays((current) => applyChange(current, notice)),
      setTeamsUrl: (classId, url) => setDays((current) => setTeamsUrl(current, classId, url)),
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
