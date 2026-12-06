import type { EffectiveRole } from '../accounts/effective-role.ts';

export const ROLES = ['student', 'starosta', 'lecturer', 'admin'] as const satisfies readonly EffectiveRole[];

export const ACTION_IDS = [
  'sign-up',
  'sign-in',
  'import-plan',
  'choose-own-groups',
  'request-group-change',
  'decide-group-change',
  'edit-group-assignments',
  'read-own-plan',
  'export-own-plan',
  'edit-teams-link',
  'submit-change-notice',
  'propose-room-change',
  'decide-room-proposal',
  'read-own-notifications',
  'assign-starosta',
] as const;

export type ActionId = (typeof ACTION_IDS)[number];
export type Cell = 'allow' | 'deny' | 'allow-if-owner';

type Maybe<T> = T | null | undefined;

export interface GroupRef {
  groupId?: Maybe<string>;
  cohortId?: Maybe<string>;
}

export interface Caller {
  userId?: Maybe<string>;
  role: EffectiveRole;
  lecturerId?: Maybe<string>;
  scopeGroupIds?: Maybe<readonly string[]>;
  scopeCohortIds?: Maybe<readonly string[]>;
  hasChosenGroups?: Maybe<boolean>;
}

export interface Resource {
  target?: Maybe<{ userId?: Maybe<string>; verifiedRole?: Maybe<string> }>;
  class?: Maybe<{ lecturerId?: Maybe<string>; groups?: Maybe<readonly GroupRef[]> }>;
  request?: Maybe<{ userId?: Maybe<string>; group?: Maybe<GroupRef> }>;
  edit?: Maybe<{ studentUserId?: Maybe<string>; groups?: Maybe<readonly GroupRef[]> }>;
  proposal?: Maybe<{ class?: Maybe<{ lecturerId?: Maybe<string> }> }>;
  plan?: Maybe<{ ownerUserId?: Maybe<string> }>;
  notification?: Maybe<{ userId?: Maybe<string> }>;
}

type Owns = (caller: Caller, resource: Resource) => boolean;
type PlainCells = Record<EffectiveRole, 'allow' | 'deny'>;
type Cells = Record<EffectiveRole, Cell>;
type ActionDef = { cells: PlainCells; owns?: undefined } | { cells: Cells; owns: Owns };

function isPresent(id: unknown): id is string {
  return typeof id === 'string' && id.length > 0;
}

function sameId(a: unknown, b: unknown): boolean {
  return isPresent(a) && isPresent(b) && a === b;
}

function differentId(a: unknown, b: unknown): boolean {
  return isPresent(a) && isPresent(b) && a !== b;
}

function listOf<T>(value: unknown): readonly T[] {
  return Array.isArray(value) ? value : [];
}

function inScope(caller: Caller, group: Maybe<GroupRef>): boolean {
  if (!group) return false;
  const { groupId, cohortId } = group;
  if (isPresent(groupId) && listOf(caller.scopeGroupIds).includes(groupId)) return true;
  return isPresent(cohortId) && listOf(caller.scopeCohortIds).includes(cohortId);
}

const everyone: PlainCells = { student: 'allow', starosta: 'allow', lecturer: 'allow', admin: 'allow' };
const adminOnly: PlainCells = { student: 'deny', starosta: 'deny', lecturer: 'deny', admin: 'allow' };
const studentLike: Cells = {
  student: 'allow-if-owner',
  starosta: 'allow-if-owner',
  lecturer: 'deny',
  admin: 'deny',
};
const starostaOnly: Cells = {
  student: 'deny',
  starosta: 'allow-if-owner',
  lecturer: 'deny',
  admin: 'deny',
};
const lecturerOnly: Cells = {
  student: 'deny',
  starosta: 'deny',
  lecturer: 'allow-if-owner',
  admin: 'deny',
};
const everyoneOwner: Cells = {
  student: 'allow-if-owner',
  starosta: 'allow-if-owner',
  lecturer: 'allow-if-owner',
  admin: 'allow-if-owner',
};

const lecturerOwnsClass: Owns = (caller, res) => sameId(res.class?.lecturerId, caller.lecturerId);
const ownsPlan: Owns = (caller, res) => sameId(res.plan?.ownerUserId, caller.userId);

const TABLE: Record<ActionId, ActionDef> = {
  'sign-up': { cells: everyone },
  'sign-in': { cells: everyone },
  'import-plan': { cells: adminOnly },
  'choose-own-groups': {
    cells: studentLike,
    owns: (caller, res) =>
      caller.hasChosenGroups === false && sameId(res.target?.userId, caller.userId),
  },
  'request-group-change': {
    cells: studentLike,
    owns: (caller, res) => sameId(res.request?.userId, caller.userId),
  },
  'decide-group-change': {
    cells: starostaOnly,
    owns: (caller, res) =>
      inScope(caller, res.request?.group) && differentId(res.request?.userId, caller.userId),
  },
  'edit-group-assignments': {
    cells: starostaOnly,
    owns: (caller, res) => {
      const groups = listOf<Maybe<GroupRef>>(res.edit?.groups);
      return (
        groups.length > 0 &&
        groups.every((group) => inScope(caller, group)) &&
        differentId(res.edit?.studentUserId, caller.userId)
      );
    },
  },
  'read-own-plan': { cells: everyoneOwner, owns: ownsPlan },
  'export-own-plan': { cells: everyoneOwner, owns: ownsPlan },
  'edit-teams-link': { cells: lecturerOnly, owns: lecturerOwnsClass },
  'submit-change-notice': { cells: lecturerOnly, owns: lecturerOwnsClass },
  'propose-room-change': {
    cells: starostaOnly,
    owns: (caller, res) =>
      listOf<Maybe<GroupRef>>(res.class?.groups).some((group) => inScope(caller, group)),
  },
  'decide-room-proposal': {
    cells: lecturerOnly,
    owns: (caller, res) => sameId(res.proposal?.class?.lecturerId, caller.lecturerId),
  },
  'read-own-notifications': {
    cells: everyoneOwner,
    owns: (caller, res) => sameId(res.notification?.userId, caller.userId),
  },
  'assign-starosta': { cells: adminOnly },
};

const DEFS: ReadonlyMap<string, ActionDef> = new Map(Object.entries(TABLE));
const ACTION_ID_SET: ReadonlySet<string> = new Set(ACTION_IDS);
const ROLE_SET: ReadonlySet<unknown> = new Set(ROLES);

export function isActionId(value: unknown): value is ActionId {
  return typeof value === 'string' && ACTION_ID_SET.has(value);
}

export function isRole(value: unknown): value is EffectiveRole {
  return ROLE_SET.has(value);
}

export function roleListAllows(list: unknown, role: unknown): boolean {
  return Array.isArray(list) && isRole(role) && list.includes(role);
}

export function cellFor(action: unknown, role: unknown): Cell {
  if (typeof action !== 'string' || !isRole(role)) return 'deny';
  return DEFS.get(action)?.cells[role] ?? 'deny';
}

export function requiresOwnership(action: unknown): boolean {
  if (typeof action !== 'string') return false;
  const cells: Cells | undefined = DEFS.get(action)?.cells;
  return cells !== undefined && Object.values(cells).includes('allow-if-owner');
}

export function can(caller: Caller, action: string, resource?: Resource | null): boolean {
  const cell = cellFor(action, caller?.role);
  if (cell === 'allow') return true;
  if (cell === 'deny') return false;
  const owns = DEFS.get(action)?.owns;
  return owns ? owns(caller, resource ?? {}) : false;
}
