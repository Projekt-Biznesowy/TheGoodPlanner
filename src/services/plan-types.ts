/**
 * Contract of the plan service mirroring `contract/openapi.yaml` (SCRUM-83, Epic SCRUM-82).
 * Implemented by `plan-mock.ts` and `plan-http.ts` behind the single `plan.ts` entry point.
 */

export type StudyDegree = 'FIRST' | 'SECOND';
export type StudyMode = 'FULL_TIME' | 'PART_TIME';

export type ClassType =
  | 'LECTURE'
  | 'EXERCISE'
  | 'LAB'
  | 'PROJECT'
  | 'SEMINAR'
  | 'LANGUAGE'
  | 'PE'
  | 'LECTURE_LAB'
  | 'LECTURE_EXERCISE';

export type DeliveryMode = 'IN_PERSON' | 'ONLINE';
export type Recurrence = 'WEEKLY' | 'WEEK_A' | 'WEEK_B' | 'SELECTED_DATES';
export type OccurrenceStatus = 'SCHEDULED' | 'CHANGED' | 'CANCELLED';
export type PlanChangeKind = 'CANCELLATION' | 'ROOM_CHANGE' | 'TIME_CHANGE' | 'EXTRA_CLASS';
export type ChangeScope = 'OCCURRENCE' | 'SERIES';

export interface PlanVersionResponse {
  cohortId: string;
  planVersion: number;
  planHash: string;
  updatedAt: string;
}

export interface CohortInfo {
  id: string;
  facultyCode: string;
  fieldName: string;
  degree: StudyDegree;
  studyMode: StudyMode;
  academicYear: string;
  semester: number;
  specialization: string | null;
}

export interface GroupChoiceCodes {
  deanGroup: string;
  labGroup: string | null;
  exerciseGroup: string | null;
  languageGroup: string | null;
}

export interface SemesterDayOff {
  date: string;
  label: string;
}

export interface SemesterCalendar {
  startDate: string;
  endDate: string;
  weekAStart: string;
  daysOff: SemesterDayOff[];
}

export interface PlanOccurrenceChangeNotice {
  id: string;
  kind: PlanChangeKind;
  scope: ChangeScope;
  comment: string | null;
}

export interface PlanOccurrence {
  id: string;
  seriesId: string;
  date: string;
  weekday: number;
  startTime: string;
  endTime: string;
  kind: ClassType;
  subjectName: string;
  subjectCode: string;
  roomCode: string;
  lecturerName: string;
  deliveryMode: DeliveryMode;
  recurrence: Recurrence;
  status: OccurrenceStatus;
  teamsLink: string | null;
  groupLabel: string;
  changeNotice: PlanOccurrenceChangeNotice | null;
}

export interface MyPlanPersonalization {
  addedSeriesIds: string[];
  hiddenSeriesIds: string[];
}

export interface MyPlanResponse {
  planVersion: number;
  planHash: string;
  savedAt: string;
  cohort: CohortInfo;
  groups: GroupChoiceCodes;
  semester: SemesterCalendar;
  occurrences: PlanOccurrence[];
  personalization: MyPlanPersonalization;
}

export interface LecturerPlanResponse {
  lecturerId: string;
  displayName: string;
  planVersion: number;
  planHash: string;
  updatedAt: string;
  occurrences: PlanOccurrence[];
}

export type PlanTransportError = 'network-error' | 'server-error' | 'unavailable';

export type PlanError =
  | 'unauthorized'
  | 'forbidden'
  | 'groups-not-chosen'
  | 'lecturer-not-linked'
  | 'invalid-input'
  | PlanTransportError;

export interface PlanVersionOptions {
  signal?: AbortSignal;
}

export type PlanVersionResult =
  | {
      ok: true;
      data: PlanVersionResponse;
      planVersion?: number;
      planHash?: string;
    }
  | { ok: false; error: PlanError };

export interface GetMyPlanOptions {
  weekStart?: string;
  ifNoneMatch?: string;
  signal?: AbortSignal;
}

export type GetMyPlanResult =
  | {
      ok: true;
      status: 'ok';
      data: MyPlanResponse;
      etag?: string;
      planVersion?: number;
      planHash?: string;
    }
  | {
      ok: true;
      status: 'not-modified';
      etag?: string;
      planVersion?: number;
      planHash?: string;
    }
  | { ok: false; error: PlanError };

export interface GetLecturerPlanOptions {
  weekStart?: string;
  signal?: AbortSignal;
}

export type GetLecturerPlanResult =
  | {
      ok: true;
      data: LecturerPlanResponse;
      planVersion?: number;
      planHash?: string;
    }
  | { ok: false; error: PlanError };

export interface PlanService {
  getPlanVersion(token: string, options?: PlanVersionOptions): Promise<PlanVersionResult>;
  getMyPlan(token: string, options?: GetMyPlanOptions): Promise<GetMyPlanResult>;
  getLecturerPlan(token: string, options?: GetLecturerPlanOptions): Promise<GetLecturerPlanResult>;
}
