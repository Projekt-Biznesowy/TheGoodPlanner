import { planService as httpPlanService } from '@/services/plan-http';
import { planService as mockPlanService } from '@/services/plan-mock';
import type { PlanService } from '@/services/plan-types';

/**
 * Returns whether the app is running against the mock plan service.
 * Evaluates to false when `EXPO_PUBLIC_API_URL` is configured (even if malformed, never falling back to mock).
 */
export function isMockPlan(apiUrl: string | undefined = process.env.EXPO_PUBLIC_API_URL): boolean {
  return !apiUrl?.trim();
}

/**
 * Single plan client entry point used by `PlanRepository`.
 * Selects the mock or HTTP implementation in one line based on `EXPO_PUBLIC_API_URL`.
 */
export const planService: PlanService = isMockPlan() ? mockPlanService : httpPlanService;

export type {
  ChangeScope,
  ClassType,
  CohortInfo,
  DeliveryMode,
  GetLecturerPlanOptions,
  GetLecturerPlanResult,
  GetMyPlanOptions,
  GetMyPlanResult,
  GroupChoiceCodes,
  LecturerPlanResponse,
  MyPlanPersonalization,
  MyPlanResponse,
  OccurrenceStatus,
  PlanChangeKind,
  PlanError,
  PlanOccurrence,
  PlanOccurrenceChangeNotice,
  PlanService,
  PlanTransportError,
  PlanVersionOptions,
  PlanVersionResponse,
  PlanVersionResult,
  Recurrence,
  SemesterCalendar,
  SemesterDayOff,
  StudyDegree,
  StudyMode,
} from '@/services/plan-types';
