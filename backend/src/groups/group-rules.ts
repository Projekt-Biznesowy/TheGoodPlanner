export const GROUP_KINDS = ['DEAN', 'EXERCISE', 'LAB', 'LANGUAGE', 'ELECTIVE', 'OTHER'] as const;

export type GroupKind = (typeof GROUP_KINDS)[number];
export type GroupSlotKind = 'DEAN' | 'LAB' | 'EXERCISE' | 'LANGUAGE';

export interface GroupInfo {
  id: string;
  code: string;
  kind: GroupKind;
  name: string;
  parentGroupId: string | null;
  parentCode: string | null;
  size: number;
  capacity: number | null;
  full: boolean;
}

export interface GroupChoiceCodes {
  deanGroup: string;
  labGroup: string | null;
  exerciseGroup: string | null;
  languageGroup: string | null;
}

export interface StudentGroupRecord {
  id: string;
  cohortId: string;
  parentGroupId: string | null;
  code: string;
  kind: GroupKind;
}

export interface SaveGroupsSelection {
  cohortId: string;
  deanGroupId: string;
  labGroupId?: string | null;
  exerciseGroupId?: string | null;
  languageGroupId?: string | null;
}

export interface ResolvedGroupMembership {
  studentGroupId: string;
  cohortId: string;
  groupKind: GroupSlotKind;
  code: string;
}

export type ValidateGroupSelectionResult =
  | {
      ok: true;
      memberships: ResolvedGroupMembership[];
      choice: GroupChoiceCodes;
    }
  | {
      ok: false;
      error: 'invalid-input' | 'not-found';
    };

export const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const GROUP_KIND_SET: ReadonlySet<string> = new Set(GROUP_KINDS);

export function isUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_REGEX.test(value);
}

export function isGroupKind(value: unknown): value is GroupKind {
  return typeof value === 'string' && GROUP_KIND_SET.has(value);
}

function capitalizeFirst(value: string): string {
  if (value.length === 0) return value;
  return value[0].toUpperCase() + value.slice(1);
}

export function formatGroupDisplayName(kind: GroupKind, code: string): string {
  const trimmed = code.trim();
  switch (kind) {
    case 'DEAN':
      return trimmed ? `Grupa dziekańska ${trimmed}` : 'Grupa dziekańska';
    case 'LAB':
      return trimmed ? `Laboratorium ${trimmed}` : 'Laboratorium';
    case 'EXERCISE':
      return trimmed ? `Ćwiczenia ${trimmed}` : 'Ćwiczenia';
    case 'LANGUAGE':
      if (!trimmed) return 'Grupa językowa';
      if (/^grupa\s+językow/i.test(trimmed)) return capitalizeFirst(trimmed);
      return `Grupa językowa ${trimmed}`;
    case 'ELECTIVE':
      if (!trimmed) return 'Grupa obieralna';
      if (/^grupa\s+obieraln/i.test(trimmed)) return capitalizeFirst(trimmed);
      return `Grupa obieralna ${trimmed}`;
    case 'OTHER':
      if (!trimmed) return 'Grupa';
      if (/^grupa(?:\s|$)/i.test(trimmed)) return capitalizeFirst(trimmed);
      return `Grupa ${trimmed}`;
  }
}

export function computeGroupOccupancy(
  size: number,
  capacity: number | null = null,
): { size: number; capacity: number | null; full: boolean } {
  const safeSize = Number.isFinite(size) ? Math.max(0, Math.trunc(size)) : 0;
  if (capacity === null || !Number.isFinite(capacity)) {
    return { size: safeSize, capacity: null, full: false };
  }
  const safeCapacity = Math.max(1, Math.trunc(capacity));
  return {
    size: safeSize,
    capacity: safeCapacity,
    full: safeSize >= safeCapacity,
  };
}

export function toGroupInfo(row: {
  id: string;
  code: string;
  kind: GroupKind;
  parentGroupId: string | null;
  parentCode: string | null;
  size: number;
  capacity?: number | null;
}): GroupInfo {
  const occupancy = computeGroupOccupancy(row.size, row.capacity ?? null);
  return {
    id: row.id,
    code: row.code,
    kind: row.kind,
    name: formatGroupDisplayName(row.kind, row.code),
    parentGroupId: row.parentGroupId,
    parentCode: row.parentCode,
    size: occupancy.size,
    capacity: occupancy.capacity,
    full: occupancy.full,
  };
}

function lookupGroup(
  groupsById: ReadonlyMap<string, StudentGroupRecord>,
  id: string,
): StudentGroupRecord | undefined {
  return groupsById.get(id) ?? groupsById.get(id.toLowerCase());
}

export function validateGroupSelection(
  selection: SaveGroupsSelection,
  groupsById: ReadonlyMap<string, StudentGroupRecord>,
): ValidateGroupSelectionResult {
  const rawLabGroupId = selection.labGroupId ?? null;
  const rawExerciseGroupId = selection.exerciseGroupId ?? null;
  const rawLanguageGroupId = selection.languageGroupId ?? null;

  if (
    !isUuid(selection.cohortId) ||
    !isUuid(selection.deanGroupId) ||
    (rawLabGroupId !== null && !isUuid(rawLabGroupId)) ||
    (rawExerciseGroupId !== null && !isUuid(rawExerciseGroupId)) ||
    (rawLanguageGroupId !== null && !isUuid(rawLanguageGroupId))
  ) {
    return { ok: false, error: 'invalid-input' };
  }

  const cohortId = selection.cohortId.toLowerCase();
  const deanGroupId = selection.deanGroupId.toLowerCase();
  const labGroupId = rawLabGroupId !== null ? rawLabGroupId.toLowerCase() : null;
  const exerciseGroupId = rawExerciseGroupId !== null ? rawExerciseGroupId.toLowerCase() : null;
  const languageGroupId = rawLanguageGroupId !== null ? rawLanguageGroupId.toLowerCase() : null;

  const deanGroup = lookupGroup(groupsById, deanGroupId);
  const labGroup = labGroupId !== null ? lookupGroup(groupsById, labGroupId) : null;
  const exerciseGroup = exerciseGroupId !== null ? lookupGroup(groupsById, exerciseGroupId) : null;
  const languageGroup = languageGroupId !== null ? lookupGroup(groupsById, languageGroupId) : null;

  if (
    !deanGroup ||
    (labGroupId !== null && !labGroup) ||
    (exerciseGroupId !== null && !exerciseGroup) ||
    (languageGroupId !== null && !languageGroup)
  ) {
    return { ok: false, error: 'not-found' };
  }

  if (deanGroup.cohortId.toLowerCase() !== cohortId || deanGroup.kind !== 'DEAN') {
    return { ok: false, error: 'invalid-input' };
  }

  const normalizedDeanId = deanGroup.id.toLowerCase();
  const subgroupChecks: Array<{ slotKind: Exclude<GroupSlotKind, 'DEAN'>; group: StudentGroupRecord | null }> = [
    { slotKind: 'LAB', group: labGroup ?? null },
    { slotKind: 'EXERCISE', group: exerciseGroup ?? null },
    { slotKind: 'LANGUAGE', group: languageGroup ?? null },
  ];

  for (const { slotKind, group } of subgroupChecks) {
    if (!group) continue;
    if (group.cohortId.toLowerCase() !== cohortId || group.kind !== slotKind) {
      return { ok: false, error: 'invalid-input' };
    }
    if (group.parentGroupId !== null && group.parentGroupId.toLowerCase() !== normalizedDeanId) {
      return { ok: false, error: 'invalid-input' };
    }
  }

  const memberships: ResolvedGroupMembership[] = [
    {
      studentGroupId: deanGroup.id,
      cohortId: deanGroup.cohortId,
      groupKind: 'DEAN',
      code: deanGroup.code,
    },
  ];

  if (labGroup) {
    memberships.push({
      studentGroupId: labGroup.id,
      cohortId: labGroup.cohortId,
      groupKind: 'LAB',
      code: labGroup.code,
    });
  }
  if (exerciseGroup) {
    memberships.push({
      studentGroupId: exerciseGroup.id,
      cohortId: exerciseGroup.cohortId,
      groupKind: 'EXERCISE',
      code: exerciseGroup.code,
    });
  }
  if (languageGroup) {
    memberships.push({
      studentGroupId: languageGroup.id,
      cohortId: languageGroup.cohortId,
      groupKind: 'LANGUAGE',
      code: languageGroup.code,
    });
  }

  return {
    ok: true,
    memberships,
    choice: {
      deanGroup: deanGroup.code,
      labGroup: labGroup?.code ?? null,
      exerciseGroup: exerciseGroup?.code ?? null,
      languageGroup: languageGroup?.code ?? null,
    },
  };
}
