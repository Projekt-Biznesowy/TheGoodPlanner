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
 * Fields of the demo accounts. Sign-up and the group choice list the cohorts of the imported plan instead
 * (`planGroupsService`).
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

const GROUP_KINDS: ReadonlySet<string> = new Set<GroupKind>(['dean', 'lab', 'exercise', 'language']);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function parsePlanGroups(raw: unknown): GroupChoice['plan'] | null {
  if (!isRecord(raw) || typeof raw.cohortId !== 'string' || !Array.isArray(raw.groups)) {
    return null;
  }
  const groups: PlanGroup[] = [];
  for (const item of raw.groups) {
    if (
      !isRecord(item) ||
      typeof item.code !== 'string' ||
      typeof item.label !== 'string' ||
      typeof item.kind !== 'string' ||
      !GROUP_KINDS.has(item.kind)
    ) {
      return null;
    }
    groups.push({ code: item.code, kind: item.kind as GroupKind, label: item.label });
  }
  return { cohortId: raw.cohortId, groups };
}

/**
 * A group choice read back from device storage; null when it is malformed.
 * Dean, lab and exercise codes may be empty: plan cohorts without exercises or without groups leave them blank.
 */
export function parseGroupChoice(raw: unknown): GroupChoice | null {
  if (!isRecord(raw)) {
    return null;
  }
  const { field, deanGroup, lab, exercise } = raw;
  if (typeof field !== 'string' || typeof deanGroup !== 'string' || typeof lab !== 'string' || typeof exercise !== 'string') {
    return null;
  }
  if (raw.plan === undefined) {
    return { field, deanGroup, lab, exercise };
  }
  const plan = parsePlanGroups(raw.plan);
  return plan ? { field, deanGroup, lab, exercise, plan } : null;
}

/** A copy that shares nothing with `choice`, plan groups included. */
export function copyGroupChoice(choice: GroupChoice): GroupChoice {
  const { plan, ...codes } = choice;
  return plan ? { ...codes, plan: { cohortId: plan.cohortId, groups: plan.groups.map((group) => ({ ...group })) } } : codes;
}
