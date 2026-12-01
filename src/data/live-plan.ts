import type { ScheduleDay } from '@/data/mock-schedule';
import type { SemesterCalendar } from '@/data/mock-semester';
import { datedWeek } from '@/data/plan-week';
import { applyChange, type ChangeNotice, setTeamsUrl } from '@/data/schedule-changes';
import { currentWeekMonday } from '@/data/semester';

/** The in-memory plan shared by the student and lecturer screens. */
export interface LivePlan {
  /** The device date the plan was last checked on. */
  today: string;
  /** Monday of the live week, the current calendar week. */
  weekMonday: string;
  /** The live week, where lecturers' changes land. */
  days: ScheduleDay[];
  /** The series every week repeats, with lecturers' whole-series changes and Teams links. */
  series: ScheduleDay[];
}

export type LivePlanAction =
  | { type: 'change'; notice: ChangeNotice }
  | { type: 'teams'; classId: string; url: string }
  /** The app came back to the foreground (or started) on `today`. */
  | { type: 'resume'; today: string };

export function startLivePlan(calendar: SemesterCalendar, template: ScheduleDay[], today: string): LivePlan {
  const weekMonday = currentWeekMonday(calendar, today);
  return { today, weekMonday, days: datedWeek(template, calendar, weekMonday), series: template };
}

export function updateLivePlan(state: LivePlan, action: LivePlanAction, calendar: SemesterCalendar): LivePlan {
  switch (action.type) {
    case 'change':
      return {
        ...state,
        days: applyChange(state.days, action.notice),
        series: action.notice.scope === 'series' ? applyChange(state.series, action.notice) : state.series,
      };
    case 'teams':
      return {
        ...state,
        days: setTeamsUrl(state.days, action.classId, action.url),
        series: setTeamsUrl(state.series, action.classId, action.url),
      };
    case 'resume': {
      if (action.today === state.today) {
        return state;
      }
      const weekMonday = currentWeekMonday(calendar, action.today);
      if (weekMonday === state.weekMonday) {
        return { ...state, today: action.today };
      }
      // A new week starts from the series; changes for single dates belonged to the old week.
      return { ...state, today: action.today, weekMonday, days: datedWeek(state.series, calendar, weekMonday) };
    }
  }
}
