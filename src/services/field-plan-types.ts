import type { ChangeKind, ClassKind } from '@/data/mock-schedule';

/**
 * Contract of the field-plan service behind the plan browser (SCRUM-63): every class of the student's field.
 * The mock in `field-plan-mock.ts` returns the classes of other groups; the student's own classes come from
 * the plan they already have. The backend replaces the mock behind `field-plan.ts` and returns the whole field.
 */

export interface FieldClass {
  id: string;
  /** Day of the plan week it falls on, e.g. `tue-10`. */
  dayId: string;
  startTime: string;
  endTime: string;
  kind: ClassKind;
  title: string;
  /** Room as shown on cards, e.g. "s. 2.14" or "aula A-1". */
  room: string;
  /** Room code used by the "Sala" filter, e.g. "2.14" or "A-1". */
  roomCode: string;
  lecturer: string;
  /** Who attends, e.g. "GL2 · L5" or "GL1–GL3". */
  groupLabel: string;
  /** Dean groups the class belongs to, for the "Grupa" filter. */
  deanGroups: string[];
  /** True for classes of the student's own groups (already in their plan). */
  mine: boolean;
  changeNotice?: string;
  changeKind?: ChangeKind;
  cancelled?: boolean;
}

export type FieldPlanResult = { ok: true; classes: FieldClass[] } | { ok: false; error: 'unavailable' };

export interface FieldPlanService {
  listClasses(): Promise<FieldPlanResult>;
}
