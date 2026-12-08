import type { GroupChoice, PlanGroup } from '@/data/groups';
import type { GroupKind } from '@/services/group-changes-types';
import type { CohortGroup, CohortSummary } from '@/services/plan-groups-types';

/**
 * Group choice on the groups of the imported plan: which sections the step shows, what is picked,
 * and the `GroupChoice` saved for the student. Sections go dean → lab → exercise → language; a group
 * is offered when any student of the cohort can be in it or when it is made of a group picked above
 * (e.g. "C2 (GL3+GL4)" after GL3).
 */

export type GroupPicks = Partial<Record<GroupKind, string>>;

export interface ChoiceSection {
  kind: GroupKind;
  options: CohortGroup[];
  picked: string;
  /** Only one group fits, so it is picked for the student. */
  fixed: boolean;
}

const ORDER: GroupKind[] = ['dean', 'lab', 'exercise', 'language'];

const KIND_NAMES: Record<GroupKind, string> = {
  dean: 'Grupa dziekańska',
  lab: 'Grupa laboratoryjna',
  exercise: 'Ćwiczenia',
  language: 'Grupa językowa',
};

function fits(group: CohortGroup, known: Set<string>, picked: Set<string>): boolean {
  const parents = group.parentCodes.filter((code) => known.has(code));
  return parents.length === 0 || parents.some((code) => picked.has(code));
}

function resolve(groups: CohortGroup[], picks: GroupPicks): ChoiceSection[] {
  const known = new Set(groups.map((group) => group.code));
  const picked = new Set<string>();
  const sections: ChoiceSection[] = [];
  for (const kind of ORDER) {
    const options = groups.filter((group) => group.kind === kind && fits(group, known, picked));
    if (options.length === 0) {
      continue;
    }
    const wanted = picks[kind];
    const pick = options.some((group) => group.code === wanted) ? (wanted as string) : options[0].code;
    picked.add(pick);
    sections.push({ kind, options, picked: pick, fixed: options.length === 1 });
  }
  return sections;
}

function picksOf(sections: ChoiceSection[]): GroupPicks {
  return Object.fromEntries(sections.map((section) => [section.kind, section.picked]));
}

/** Sections of the step for the current picks; a pick that no longer fits shows the first option. */
export function choiceSections(groups: CohortGroup[], picks: GroupPicks): ChoiceSection[] {
  return resolve(groups, picks);
}

/** Starting picks: the first group of every section, as the prototype starts with a selection. */
export function initialPicks(groups: CohortGroup[]): GroupPicks {
  return picksOf(resolve(groups, {}));
}

/** Picks a group; the sections below keep their pick when it still fits, otherwise take their first option. */
export function pickGroup(groups: CohortGroup[], picks: GroupPicks, kind: GroupKind, code: string): GroupPicks {
  return picksOf(resolve(groups, { ...picks, [kind]: code }));
}

/**
 * The choice saved for the student. `plan` holds the picked groups; the older fields keep the dean group
 * (GL group or year group, else the lab group), the lab group and the exercise group for the screens still on demo data.
 */
export function planChoice(cohort: CohortSummary, groups: CohortGroup[], picks: GroupPicks): GroupChoice {
  const sections = resolve(groups, picks);
  const chosen: PlanGroup[] = sections.map((section) => {
    const group = section.options.find((option) => option.code === section.picked) as CohortGroup;
    return { code: group.code, kind: group.kind, label: group.label };
  });
  const codeOf = (kind: GroupKind) => chosen.find((group) => group.kind === kind)?.code ?? '';
  return {
    field: cohort.label,
    deanGroup: codeOf('dean') || codeOf('lab'),
    lab: codeOf('lab'),
    exercise: codeOf('exercise'),
    plan: { cohortId: cohort.id, groups: chosen },
  };
}

/** Section title on the group choice step. */
export function sectionTitle(kind: GroupKind): string {
  return KIND_NAMES[kind];
}

/**
 * Grid columns for a section, sized for a 375 px screen: three short codes in a row (fewer when there are fewer),
 * two codes of five or six characters, one longer code per row.
 */
export function sectionColumns(codes: string[]): number {
  if (codes.some((code) => code.length > 6)) {
    return 1;
  }
  if (codes.some((code) => code.length > 4)) {
    return Math.min(codes.length, 2);
  }
  return codes.length <= 4 ? Math.max(codes.length, 1) : 3;
}

/**
 * Name on the Grupa screen, e.g. "Grupa dziekańska GL3", "Grupa laboratoryjna L1";
 * a dean group named in words gets a colon: "Grupa dziekańska: grupa 11".
 */
export function planGroupName(group: PlanGroup): string {
  const separator = group.kind === 'dean' && group.code.includes(' ') ? ': ' : ' ';
  return `${KIND_NAMES[group.kind]}${separator}${group.code}`;
}

/** Second line on the Grupa screen: the group as written in the plan. */
export function planGroupDescription(group: PlanGroup): string {
  return `W planie: ${group.label}`;
}

/** Hint under a fixed section, e.g. "C2 łączy GL3 i GL4." */
export function fixedSectionHint(group: CohortGroup): string | null {
  if (group.parentCodes.length < 2) {
    return null;
  }
  const head = group.parentCodes.slice(0, -1).join(', ');
  return `${group.code} łączy ${head} i ${group.parentCodes[group.parentCodes.length - 1]}.`;
}

/** Cohort shown first: the one picked at sign-up (by its label), else the first cohort of the plan. */
export function initialCohortId(cohorts: CohortSummary[], field: string | null | undefined): string | null {
  return cohorts.find((cohort) => cohort.label === field)?.id ?? cohorts[0]?.id ?? null;
}
