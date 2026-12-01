import { createContext, type ReactNode, useContext, useMemo, useState } from 'react';

import { SCHEDULE_DAYS, type ScheduleDay } from '@/data/mock-schedule';
import { WINTER_SEMESTER_2026 } from '@/data/mock-semester';
import { datedWeek } from '@/data/plan-week';
import { applyChange, type ChangeNotice, setTeamsUrl } from '@/data/schedule-changes';
import { currentWeekMonday, localIsoDate } from '@/data/semester';

interface ScheduleValue {
  /** The live week: the current calendar week, where lecturers' changes land. */
  days: ScheduleDay[];
  /** Monday of the live week, fixed when the app starts. */
  weekMonday: string;
  /** The device date when the app started. */
  today: string;
  applyChange: (notice: ChangeNotice) => void;
  setTeamsUrl: (classId: string, url: string) => void;
}

const ScheduleContext = createContext<ScheduleValue | null>(null);

function startWeek() {
  const today = localIsoDate(new Date());
  const weekMonday = currentWeekMonday(WINTER_SEMESTER_2026, today);
  return { today, weekMonday, days: datedWeek(SCHEDULE_DAYS, WINTER_SEMESTER_2026, weekMonday) };
}

/** In-memory mock plan shared by the student plan and lecturer screens. */
export function ScheduleProvider({ children }: { children: ReactNode }) {
  const [start] = useState(startWeek);
  const [days, setDays] = useState<ScheduleDay[]>(start.days);

  const value = useMemo<ScheduleValue>(
    () => ({
      days,
      weekMonday: start.weekMonday,
      today: start.today,
      applyChange: (notice) => setDays((current) => applyChange(current, notice)),
      setTeamsUrl: (classId, url) => setDays((current) => setTeamsUrl(current, classId, url)),
    }),
    [days, start],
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
