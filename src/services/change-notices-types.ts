import type { ChangeKind } from '@/data/schedule-changes';

/**
 * Contract of the change-notices service used by the lecturer change form (SCRUM-67).
 * The mock in `change-notices-mock.ts` implements it now; the backend replaces the mock behind `change-notices.ts`.
 * Payload fields and error codes will be aligned with the Phase 0 API contract (SCRUM-47) once drafted.
 */

export type ChangeNoticeScope = 'occurrence' | 'series';

export interface SubmitChangeNoticeInput {
  classId: string;
  kind: ChangeKind;
  scope: ChangeNoticeScope;
  room?: string;
  dayId?: string;
  startTime?: string;
  comment?: string;
}

export type ChangeNoticeSubmitError = 'unavailable' | 'not-allowed' | 'invalid-input';

export type SubmitChangeNoticeResult =
  | { ok: true; id: string }
  | { ok: false; error: ChangeNoticeSubmitError };

export interface ChangeNoticesService {
  submit(input: SubmitChangeNoticeInput): Promise<SubmitChangeNoticeResult>;
}
