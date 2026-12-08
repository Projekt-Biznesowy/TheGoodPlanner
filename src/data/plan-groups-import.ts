import type { ParsedOferta } from '@/data/plan-parser';
import type { GroupKind } from '@/services/group-changes-types';
import type { CohortGroup, CohortSummary } from '@/services/plan-groups-types';

/**
 * Reads the student groups of one plan band (a cohort) from the parsed PK plan.
 * Used to build the plan-groups mock from the plan files; the plan import on the backend does the same job.
 *
 * Group labels in the PK plans:
 * - INF: "GL1", "CY_GL1", "SIRR_GL"… are dean groups, as `GET /groups` classifies them (the file legend calls GL
 *   a lab group, but it is the group a student belongs to); exercise groups are written "C1 (GL1+GL2)",
 *   language groups "grupa językowa J1 (mieszana)" or "poziom C1 · GL3 + GL2".
 * - MAT: one year group used by lectures and other classes ("grupa 11"), lab groups "L1", lektorat groups "1".
 * Electives, volunteers, PE groups, specializations and classes shared by two groups are not groups to choose.
 */

const WHOLE_YEAR = /cały rocznik|wskazani uczestnicy/i;
const NOT_CHOSEN = /obieral|ochotnik|^gr\.\s*\d+$/i;
const LANGUAGE_LABEL = /grupa językowa|^poziom\s/i;
const EXERCISE_OF_GROUPS = /^(\S+)\s*\(([^()]+\+[^()]+)\)$/;
const GL_CODE = /\b(?:[A-Z]+_)?GL\d+\b/g;
/** A GL group label, the dean group of INF plans: "GL1", "CY_GL1", "SIRR_GL". */
const DEAN_CODE = /^(?:GL\d+|[A-Z]+_GL\d*)$/;

const LECTURE_KINDS = new Set(['W', 'W+L', 'W/C', 'sem']);
const LAB_KINDS = new Set(['L', 'lab', 'P', 'proj']);
const EXERCISE_KINDS = new Set(['C', 'ćw']);
const LANGUAGE_KINDS = new Set(['lek']);
const PE_KINDS = new Set(['WF']);

const KIND_ORDER: GroupKind[] = ['dean', 'lab', 'exercise', 'language'];

function every(kinds: Set<string>, allowed: Set<string>): boolean {
  return [...kinds].every((kind) => allowed.has(kind));
}

function some(kinds: Set<string>, allowed: Set<string>): boolean {
  return [...kinds].some((kind) => allowed.has(kind));
}

function languageGroup(label: string): CohortGroup {
  const parentCodes = label.match(GL_CODE) ?? [];
  const named = label.match(/\bJ\d+\b/);
  const level = label.match(/^poziom\s+(\S+)/i);
  let code = label;
  if (named) {
    code = named[0];
  } else if (level) {
    code = parentCodes.length > 0 ? `${level[1]} (${parentCodes.join('+')})` : level[1];
  }
  return { code, kind: 'language', label, parentCodes };
}

/** Kind of a label from how the plan uses it, or null when it is not a group a student picks. */
function classify(label: string, kinds: Set<string>): CohortGroup | null {
  if (NOT_CHOSEN.test(label) || every(kinds, PE_KINDS)) {
    return null;
  }
  if (LANGUAGE_LABEL.test(label) || every(kinds, LANGUAGE_KINDS)) {
    return languageGroup(label);
  }
  const ofGroups = label.match(EXERCISE_OF_GROUPS);
  if (ofGroups) {
    const parentCodes = ofGroups[2].split('+').map((code) => code.trim());
    return { code: ofGroups[1], kind: 'exercise', label, parentCodes };
  }
  if (label.includes(' + ')) {
    return null;
  }
  if (DEAN_CODE.test(label)) {
    return { code: label, kind: 'dean', label, parentCodes: [] };
  }
  const lectures = some(kinds, LECTURE_KINDS);
  const others = [...kinds].some((kind) => !LECTURE_KINDS.has(kind) && !PE_KINDS.has(kind));
  if (lectures && others) {
    return { code: label, kind: 'dean', label, parentCodes: [] };
  }
  if (lectures) {
    return null;
  }
  if (every(kinds, EXERCISE_KINDS)) {
    return { code: label, kind: 'exercise', label, parentCodes: [] };
  }
  if (some(kinds, LAB_KINDS)) {
    return { code: label, kind: 'lab', label, parentCodes: [] };
  }
  return null;
}

/** Student groups of one plan band, dean → lab → exercise → language, codes in natural order. */
export function groupsFromOferta(oferta: ParsedOferta): CohortGroup[] {
  const uses = new Map<string, Set<string>>();
  for (const day of oferta.plan) {
    for (const item of day.zajecia) {
      const label = item.grupa?.trim();
      if (!label || WHOLE_YEAR.test(label)) {
        continue;
      }
      const kinds = uses.get(label) ?? new Set<string>();
      kinds.add(item.rodzaj);
      uses.set(label, kinds);
    }
  }

  const groups: CohortGroup[] = [];
  for (const [label, kinds] of uses) {
    const group = classify(label, kinds);
    if (group && !groups.some((known) => known.code === group.code)) {
      groups.push(group);
    }
  }

  // With a single year group, labs and free exercise groups belong to it (MAT layout).
  const deans = groups.filter((group) => group.kind === 'dean');
  const withParents =
    deans.length === 1
      ? groups.map((group) =>
          (group.kind === 'lab' || group.kind === 'exercise') && group.parentCodes.length === 0
            ? { ...group, parentCodes: [deans[0].code] }
            : group,
        )
      : groups;

  return withParents.sort(
    (a, b) =>
      KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind) ||
      a.code.localeCompare(b.code, 'pl', { numeric: true }),
  );
}

/** Cohort of one plan band: `<file key>:<band id>`, labelled "<field>, <band>". */
export function cohortFromOferta(fileKey: string, oferta: ParsedOferta): CohortSummary {
  return {
    id: `${fileKey}:${oferta.id}`,
    label: oferta.kierunek ? `${oferta.kierunek}, ${oferta.etykieta}` : oferta.etykieta,
  };
}
