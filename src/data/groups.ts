/**
 * Group codes from the WyborGrupy prototype: dean groups GL1–GL6, four lab subgroups
 * and two exercise groups per dean group.
 */

export interface GroupChoice {
  /** Field of study and year, e.g. "Informatyka, I st., rok 2". */
  field: string;
  gl: string;
  lab: string;
  cw: string;
}

export const DEAN_GROUPS = ['GL1', 'GL2', 'GL3', 'GL4', 'GL5', 'GL6'];

/** "Kierunek i rocznik" options on the sign-up screen (Rejestracja). */
export const REGISTER_FIELDS = ['Informatyka, I st., rok 2', 'Informatyka, I st., rok 1', 'Inny kierunek'];

/** "Kierunek i rocznik" options on the group choice screen (WyborGrupy). */
export const GROUP_FIELDS = ['Informatyka, I st., rok 2', 'Informatyka, I st., rok 1', 'Teleinformatyka, I st., rok 2'];

function groupNumber(gl: string): number {
  return Number(gl.slice(2));
}

export function labCodes(gl: string): string[] {
  const n = groupNumber(gl);
  return [1, 2, 3, 4].map((i) => `L${(n - 1) * 4 + i}`);
}

export function exerciseCodes(gl: string): string[] {
  const n = groupNumber(gl);
  return [`C${n * 2 - 1}`, `C${n * 2}`];
}

/** Starting selection, as in the prototype. */
export const INITIAL_CHOICE: GroupChoice = { field: GROUP_FIELDS[0], gl: 'GL1', lab: 'L3', cw: 'C2' };

/** Picks a dean group; lab and exercises fall back to the group's first codes when they do not belong to it. */
export function selectDeanGroup(choice: GroupChoice, gl: string): GroupChoice {
  const labs = labCodes(gl);
  const exercises = exerciseCodes(gl);
  return {
    ...choice,
    gl,
    lab: labs.includes(choice.lab) ? choice.lab : labs[0],
    cw: exercises.includes(choice.cw) ? choice.cw : exercises[0],
  };
}

export function initialGroupField(userField: string | null | undefined): string {
  return userField && GROUP_FIELDS.includes(userField) ? userField : GROUP_FIELDS[0];
}

export function choiceSummary(choice: GroupChoice): string {
  return `${choice.gl}, ${choice.lab}, ${choice.cw}`;
}

export function groupsHeader(choice: GroupChoice): string {
  return `Z Twoich grup: ${choice.gl} · lab ${choice.lab}`;
}
