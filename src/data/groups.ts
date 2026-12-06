import type { GroupKind } from '@/services/group-changes-types';

/**
 * Group codes from the WyborGrupy prototype: dean groups GL1–GL6, four lab subgroups
 * and two exercise groups per dean group.
 */

/** A group picked from the imported plan, e.g. GL3, "C2 (GL3+GL4)" or J1. */
export interface PlanGroup {
  code: string;
  kind: GroupKind;
  /** Name as written in the plan. */
  label: string;
}

export interface GroupChoice {
  /** Field of study and year, e.g. "Informatyka, I st., rok 2". */
  field: string;
  deanGroup: string;
  lab: string;
  exercise: string;
  /**
   * Groups picked from the imported plan, in the order dean, lab, exercise, language.
   * Absent for choices made on the prototype groups (demo accounts).
   */
  plan?: { cohortId: string; groups: PlanGroup[] };
}

export const DEAN_GROUPS = ['GL1', 'GL2', 'GL3', 'GL4', 'GL5', 'GL6'];

/**
 * "Kierunek i rocznik" options, shared by sign-up (Rejestracja) and the group choice (WyborGrupy),
 * so the field picked at sign-up is still selected in step 2.
 */
export const FIELDS = ['Informatyka, I st., rok 2', 'Informatyka, I st., rok 1', 'Teleinformatyka, I st., rok 2'];

function groupNumber(deanGroup: string): number {
  return Number(deanGroup.slice(2));
}

export function labCodes(deanGroup: string): string[] {
  const n = groupNumber(deanGroup);
  return [1, 2, 3, 4].map((i) => `L${(n - 1) * 4 + i}`);
}

export function exerciseCodes(deanGroup: string): string[] {
  const n = groupNumber(deanGroup);
  return [`C${n * 2 - 1}`, `C${n * 2}`];
}

/** Starting selection, as in the prototype. */
export const INITIAL_CHOICE: GroupChoice = { field: FIELDS[0], deanGroup: 'GL1', lab: 'L3', exercise: 'C2' };

/** Picks a dean group; lab and exercises fall back to the group's first codes when they do not belong to it. */
export function selectDeanGroup(choice: GroupChoice, deanGroup: string): GroupChoice {
  const labs = labCodes(deanGroup);
  const exercises = exerciseCodes(deanGroup);
  return {
    ...choice,
    deanGroup,
    lab: labs.includes(choice.lab) ? choice.lab : labs[0],
    exercise: exercises.includes(choice.exercise) ? choice.exercise : exercises[0],
  };
}

export function initialGroupField(userField: string | null | undefined): string {
  return userField && FIELDS.includes(userField) ? userField : FIELDS[0];
}

const WHOLE_YEAR = 'cały rocznik';

function planCodes(choice: GroupChoice): string[] | null {
  return choice.plan ? choice.plan.groups.map((group) => group.code) : null;
}

export function choiceSummary(choice: GroupChoice): string {
  const codes = planCodes(choice);
  if (codes) {
    return codes.length > 0 ? codes.join(', ') : WHOLE_YEAR;
  }
  return `${choice.deanGroup}, ${choice.lab}, ${choice.exercise}`;
}

export function groupsHeader(choice: GroupChoice): string {
  const codes = planCodes(choice);
  if (codes) {
    return `Z Twoich grup: ${codes.length > 0 ? codes.join(' · ') : WHOLE_YEAR}`;
  }
  return `Z Twoich grup: ${choice.deanGroup} · lab ${choice.lab}`;
}

/** True when both choices hold the same plan groups (or both are prototype choices). */
export function samePlanGroups(a: GroupChoice, b: GroupChoice): boolean {
  if (!a.plan || !b.plan) {
    return !a.plan && !b.plan;
  }
  const codesA = planCodes(a) as string[];
  const codesB = planCodes(b) as string[];
  return (
    a.plan.cohortId === b.plan.cohortId &&
    codesA.length === codesB.length &&
    codesA.every((code, index) => code === codesB[index])
  );
}
