/**
 * Contract of the plan refresh (SCRUM-60): the app asks for the newest plan and learns when the plan
 * on the device was saved. The stored plan itself comes with offline storage (ROADMAP C3).
 */
export type PlanSyncResult = { ok: true; savedAt: string } | { ok: false; savedAt: string | null };

export interface PlanSyncService {
  refresh(): Promise<PlanSyncResult>;
}
