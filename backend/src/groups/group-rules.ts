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

export function validateGroupSelection(
  selection: SaveGroupsSelection,
  groupsById: ReadonlyMap<string, StudentGroupRecord>,
): ValidateGroupSelectionResult {
  const labGroupId = selection.labGroupId ?? null;
  const exerciseGroupId = selection.exerciseGroupId ?? null;
  const languageGroupId = selection.languageGroupId ?? null;

  if (
    !isUuid(selection.cohortId) ||
    !isUuid(selection.deanGroupId) ||
    (labGroupId !== null && !isUuid(labGroupId)) ||
    (exerciseGroupId !== null && !isUuid(exerciseGroupId)) ||
    (languageGroupId !== null && !isUuid(languageGroupId))
  ) {
    return { ok: false, error: 'invalid-input' };
  }

  const deanGroup = groupsById.get(selection.deanGroupId);
  const labGroup = labGroupId !== null ? groupsById.get(labGroupId) : null;
  const exerciseGroup = exerciseGroupId !== null ? groupsById.get(exerciseGroupId) : null;
  const languageGroup = languageGroupId !== null ? groupsById.get(languageGroupId) : null;

  if (
    !deanGroup ||
    (labGroupId !== null && !labGroup) ||
    (exerciseGroupId !== null && !exerciseGroup) ||
    (languageGroupId !== null && !languageGroup)
  ) {
    return { ok: false, error: 'not-found' };
  }

  if (deanGroup.cohortId !== selection.cohortId || deanGroup.kind !== 'DEAN') {
    return { ok: false, error: 'invalid-input' };
  }

  const subgroupChecks: Array<{ slotKind: Exclude<GroupSlotKind, 'DEAN'>; group: StudentGroupRecord | null }> = [
    { slotKind: 'LAB', group: labGroup ?? null },
    { slotKind: 'EXERCISE', group: exerciseGroup ?? null },
    { slotKind: 'LANGUAGE', group: languageGroup ?? null },
  ];

  for (const { slotKind, group } of subgroupChecks) {
    if (!group) continue;
    if (group.cohortId !== selection.cohortId || group.kind !== slotKind) {
      return { ok: false, error: 'invalid-input' };
    }
    if (group.parentGroupId !== null && group.parentGroupId !== deanGroup.id) {
      return { ok: false, error: 'invalid-input' };
    }
  }

  const memberships: ResolvedGroupMembership[] = [
    {
      studentGroupId: deanGroup.id,
      cohortId: selection.cohortId,
      groupKind: 'DEAN',
      code: deanGroup.code,
    },
  ];

  if (labGroup) {
    memberships.push({
      studentGroupId: labGroup.id,
      cohortId: selection.cohortId,
      groupKind: 'LAB',
      code: labGroup.code,
    });
  }
  if (exerciseGroup) {
    memberships.push({
      studentGroupId: exerciseGroup.id,
      cohortId: selection.cohortId,
      groupKind: 'EXERCISE',
      code: exerciseGroup.code,
    });
  }
  if (languageGroup) {
    memberships.push({
      studentGroupId: languageGroup.id,
      cohortId: selection.cohortId,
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
