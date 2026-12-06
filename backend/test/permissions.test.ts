import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { EffectiveRole } from '../src/accounts/effective-role.ts';
import {
  ACTION_IDS,
  ROLES as MODULE_ROLES,
  can,
  cellFor,
  isActionId,
  isRole,
  requiresOwnership,
  roleListAllows,
  type Caller,
  type Resource,
} from '../src/auth/permissions.ts';

type Cell = 'allow' | 'deny' | 'allow-if-owner';

const ROLES: readonly EffectiveRole[] = ['student', 'starosta', 'lecturer', 'admin'];

const MATRIX: Record<string, readonly [Cell, Cell, Cell, Cell]> = {
  'sign-up': ['allow', 'allow', 'allow', 'allow'],
  'sign-in': ['allow', 'allow', 'allow', 'allow'],
  'import-plan': ['deny', 'deny', 'deny', 'allow'],
  'choose-own-groups': ['allow-if-owner', 'allow-if-owner', 'deny', 'deny'],
  'request-group-change': ['allow-if-owner', 'allow-if-owner', 'deny', 'deny'],
  'decide-group-change': ['deny', 'allow-if-owner', 'deny', 'deny'],
  'edit-group-assignments': ['deny', 'allow-if-owner', 'deny', 'deny'],
  'read-own-plan': ['allow-if-owner', 'allow-if-owner', 'allow-if-owner', 'allow-if-owner'],
  'export-own-plan': ['allow-if-owner', 'allow-if-owner', 'allow-if-owner', 'allow-if-owner'],
  'edit-teams-link': ['deny', 'deny', 'allow-if-owner', 'deny'],
  'submit-change-notice': ['deny', 'deny', 'allow-if-owner', 'deny'],
  'propose-room-change': ['deny', 'allow-if-owner', 'deny', 'deny'],
  'decide-room-proposal': ['deny', 'deny', 'allow-if-owner', 'deny'],
  'read-own-notifications': [
    'allow-if-owner',
    'allow-if-owner',
    'allow-if-owner',
    'allow-if-owner',
  ],
  'assign-starosta': ['deny', 'deny', 'deny', 'allow'],
};

interface Scenario {
  owner: Resource;
  foreign: Resource;
  missingFacts: Resource[];
  missingCallerFacts: Partial<Caller>[];
}

const SCENARIOS: Record<string, Scenario> = {
  'choose-own-groups': {
    owner: { target: { userId: 'u-caller' } },
    foreign: { target: { userId: 'u-other' } },
    missingFacts: [
      { target: {} },
      { target: { userId: null } },
      { target: { userId: '' } },
      { target: null },
    ],
    missingCallerFacts: [
      { userId: undefined },
      { userId: null },
      { userId: '' },
      { hasChosenGroups: undefined },
    ],
  },
  'request-group-change': {
    owner: { request: { userId: 'u-caller', group: { groupId: 'g-9' } } },
    foreign: { request: { userId: 'u-other', group: { groupId: 'g-1' } } },
    missingFacts: [
      { request: {} },
      { request: { userId: null, group: { groupId: 'g-1' } } },
      { request: { userId: '', group: { groupId: 'g-1' } } },
    ],
    missingCallerFacts: [{ userId: undefined }, { userId: null }, { userId: '' }],
  },
  'decide-group-change': {
    owner: { request: { userId: 'u-other', group: { groupId: 'g-1', cohortId: 'c-9' } } },
    foreign: { request: { userId: 'u-caller', group: { groupId: 'g-1' } } },
    missingFacts: [
      { request: { userId: 'u-other' } },
      { request: { group: { groupId: 'g-1' } } },
      { request: { userId: null, group: { groupId: 'g-1' } } },
      { request: { userId: '', group: { groupId: 'g-1' } } },
      { request: { userId: 'u-other', group: { groupId: '' } } },
      { request: null },
    ],
    missingCallerFacts: [
      { userId: undefined },
      { userId: null },
      { userId: '' },
      { scopeGroupIds: undefined, scopeCohortIds: undefined },
      { scopeGroupIds: null, scopeCohortIds: null },
    ],
  },
  'edit-group-assignments': {
    owner: { edit: { studentUserId: 'u-other', groups: [{ groupId: 'g-1' }] } },
    foreign: { edit: { studentUserId: 'u-caller', groups: [{ groupId: 'g-1' }] } },
    missingFacts: [
      { edit: { groups: [{ groupId: 'g-1' }] } },
      { edit: { studentUserId: null, groups: [{ groupId: 'g-1' }] } },
      { edit: { studentUserId: '', groups: [{ groupId: 'g-1' }] } },
      { edit: { studentUserId: 'u-other', groups: [{ groupId: '' }] } },
      { edit: { studentUserId: 'u-other' } },
      { edit: { studentUserId: 'u-other', groups: null } },
      { edit: { studentUserId: 'u-other', groups: [] } },
    ],
    missingCallerFacts: [
      { userId: undefined },
      { userId: null },
      { userId: '' },
      { scopeGroupIds: undefined, scopeCohortIds: undefined },
    ],
  },
  'read-own-plan': {
    owner: { plan: { ownerUserId: 'u-caller' } },
    foreign: { plan: { ownerUserId: 'u-other' } },
    missingFacts: [
      { plan: {} },
      { plan: { ownerUserId: null } },
      { plan: { ownerUserId: '' } },
      { plan: null },
    ],
    missingCallerFacts: [{ userId: undefined }, { userId: null }, { userId: '' }],
  },
  'export-own-plan': {
    owner: { plan: { ownerUserId: 'u-caller' } },
    foreign: { plan: { ownerUserId: 'u-other' } },
    missingFacts: [
      { plan: {} },
      { plan: { ownerUserId: null } },
      { plan: { ownerUserId: '' } },
      { plan: null },
    ],
    missingCallerFacts: [{ userId: undefined }, { userId: null }, { userId: '' }],
  },
  'edit-teams-link': {
    owner: { class: { lecturerId: 'l-1', groups: [] } },
    foreign: { class: { lecturerId: 'l-2', groups: [] } },
    missingFacts: [
      { class: {} },
      { class: { lecturerId: null } },
      { class: { lecturerId: '' } },
      { class: null },
    ],
    missingCallerFacts: [{ lecturerId: undefined }, { lecturerId: null }, { lecturerId: '' }],
  },
  'submit-change-notice': {
    owner: { class: { lecturerId: 'l-1', groups: [] } },
    foreign: { class: { lecturerId: 'l-2', groups: [] } },
    missingFacts: [
      { class: {} },
      { class: { lecturerId: null } },
      { class: { lecturerId: '' } },
      { class: null },
    ],
    missingCallerFacts: [{ lecturerId: undefined }, { lecturerId: null }, { lecturerId: '' }],
  },
  'propose-room-change': {
    owner: { class: { groups: [{ groupId: 'g-1' }] } },
    foreign: { class: { groups: [{ groupId: 'g-2' }] } },
    missingFacts: [
      { class: {} },
      { class: { groups: null } },
      { class: { groups: [] } },
      { class: { groups: [{ groupId: '' }] } },
      { class: null },
    ],
    missingCallerFacts: [
      { scopeGroupIds: [''], scopeCohortIds: [''] },
      { scopeGroupIds: undefined, scopeCohortIds: undefined },
      { scopeGroupIds: null, scopeCohortIds: null },
      { scopeGroupIds: [], scopeCohortIds: [] },
    ],
  },
  'decide-room-proposal': {
    owner: { proposal: { class: { lecturerId: 'l-1' } } },
    foreign: { proposal: { class: { lecturerId: 'l-2' } } },
    missingFacts: [
      { proposal: {} },
      { proposal: { class: {} } },
      { proposal: { class: { lecturerId: null } } },
      { proposal: { class: { lecturerId: '' } } },
      { proposal: null },
    ],
    missingCallerFacts: [{ lecturerId: undefined }, { lecturerId: null }, { lecturerId: '' }],
  },
  'read-own-notifications': {
    owner: { notification: { userId: 'u-caller' } },
    foreign: { notification: { userId: 'u-other' } },
    missingFacts: [
      { notification: {} },
      { notification: { userId: null } },
      { notification: { userId: '' } },
      { notification: null },
    ],
    missingCallerFacts: [{ userId: undefined }, { userId: null }, { userId: '' }],
  },
};

function callerOf(role: EffectiveRole, overrides: Partial<Caller> = {}): Caller {
  return {
    userId: 'u-caller',
    role,
    lecturerId: 'l-1',
    scopeGroupIds: ['g-1'],
    scopeCohortIds: ['c-1'],
    hasChosenGroups: false,
    ...overrides,
  };
}

function owningResource(action: string): Resource {
  return SCENARIOS[action]?.owner ?? {};
}

test('the literal matrix has 15 actions and every role column', () => {
  assert.equal(Object.keys(MATRIX).length, 15);
  for (const cells of Object.values(MATRIX)) assert.equal(cells.length, 4);
});

for (const [action, cells] of Object.entries(MATRIX)) {
  ROLES.forEach((role, index) => {
    const cell = cells[index] as Cell;
    const an = /^[aeiou]/.test(role) ? 'an' : 'a';

    if (cell === 'allow') {
      test(`${an} ${role} may ${action} even when every resource fact is missing`, () => {
        assert.equal(can(callerOf(role), action), true);
        assert.equal(can(callerOf(role), action, {}), true);
        assert.equal(can(callerOf(role), action, owningResource(action)), true);
      });
    } else if (cell === 'deny') {
      test(`${an} ${role} may not ${action} even with an owning resource`, () => {
        assert.equal(can(callerOf(role), action, owningResource(action)), false);
        assert.equal(can(callerOf(role), action), false);
      });
    } else {
      const scenario = SCENARIOS[action] as Scenario;
      test(`${an} ${role} may ${action} on an owned resource`, () => {
        assert.equal(can(callerOf(role), action, scenario.owner), true);
      });
      test(`${an} ${role} may not ${action} on a resource of someone else`, () => {
        assert.equal(can(callerOf(role), action, scenario.foreign), false);
      });
      test(`${an} ${role} may not ${action} without any resource`, () => {
        assert.equal(can(callerOf(role), action), false);
        assert.equal(can(callerOf(role), action, null), false);
        assert.equal(can(callerOf(role), action, {}), false);
      });
      test(`${an} ${role} may not ${action} when a needed fact is missing`, () => {
        for (const resource of scenario.missingFacts) {
          assert.equal(can(callerOf(role), action, resource), false);
        }
        for (const overrides of scenario.missingCallerFacts) {
          assert.equal(can(callerOf(role, overrides), action, scenario.owner), false);
        }
      });
    }
  });
}

test('a lecturer with no lecturerId does not match a class with no lecturerId', () => {
  const lecturer = callerOf('lecturer', { lecturerId: undefined });
  for (const action of ['edit-teams-link', 'submit-change-notice']) {
    assert.equal(can(lecturer, action, { class: { groups: [] } }), false);
    assert.equal(can(lecturer, action, { class: { lecturerId: null } }), false);
  }
  assert.equal(can(lecturer, 'decide-room-proposal', { proposal: { class: {} } }), false);
});

test('a lecturer with an empty lecturerId does not match a class with an empty lecturerId', () => {
  const lecturer = callerOf('lecturer', { lecturerId: '' });
  for (const action of ['edit-teams-link', 'submit-change-notice']) {
    assert.equal(can(lecturer, action, { class: { lecturerId: '', groups: [] } }), false);
  }
  assert.equal(
    can(lecturer, 'decide-room-proposal', { proposal: { class: { lecturerId: '' } } }),
    false,
  );
});

test('an empty group id never matches a scope list holding an empty string', () => {
  const caller = callerOf('starosta', { scopeGroupIds: [''], scopeCohortIds: [''] });
  const group = { groupId: '', cohortId: '' };
  assert.equal(can(caller, 'propose-room-change', { class: { groups: [group] } }), false);
  assert.equal(can(caller, 'decide-group-change', { request: { userId: 'u-other', group } }), false);
  assert.equal(
    can(caller, 'edit-group-assignments', { edit: { studentUserId: 'u-other', groups: [group] } }),
    false,
  );
});

test('an admin with a linked lecturerId may not submit a change notice for their own class', () => {
  const admin = callerOf('admin', { lecturerId: 'l-1' });
  const ownClass = { class: { lecturerId: 'l-1', groups: [] } };
  assert.equal(can(admin, 'submit-change-notice', ownClass), false);
  assert.equal(can(admin, 'edit-teams-link', ownClass), false);
});

test('two absent user ids never match for plan, notification and group actions', () => {
  for (const role of ROLES) {
    for (const userId of [undefined, null, '']) {
      const caller = callerOf(role, { userId });
      assert.equal(can(caller, 'read-own-plan', { plan: { ownerUserId: userId } }), false);
      assert.equal(can(caller, 'export-own-plan', { plan: { ownerUserId: userId } }), false);
      assert.equal(
        can(caller, 'read-own-notifications', { notification: { userId } }),
        false,
      );
      assert.equal(can(caller, 'choose-own-groups', { target: { userId } }), false);
      assert.equal(can(caller, 'request-group-change', { request: { userId } }), false);
    }
  }
});

test('groups are chosen once so a student who has chosen groups is denied', () => {
  const resource = { target: { userId: 'u-caller' } };
  assert.equal(can(callerOf('student', { hasChosenGroups: false }), 'choose-own-groups', resource), true);
  assert.equal(can(callerOf('student', { hasChosenGroups: true }), 'choose-own-groups', resource), false);
});

test('a student with an unknown group choice state is denied choosing groups', () => {
  const resource = { target: { userId: 'u-caller' } };
  assert.equal(can(callerOf('student', { hasChosenGroups: undefined }), 'choose-own-groups', resource), false);
  assert.equal(can(callerOf('student', { hasChosenGroups: null }), 'choose-own-groups', resource), false);
});

test('a starosta cannot decide their own group change request', () => {
  const resource = { request: { userId: 'u-caller', group: { groupId: 'g-1' } } };
  assert.equal(can(callerOf('starosta'), 'decide-group-change', resource), false);
});

test('a starosta cannot decide a request for a group outside their scope', () => {
  const resource = { request: { userId: 'u-other', group: { groupId: 'g-2', cohortId: 'c-2' } } };
  assert.equal(can(callerOf('starosta'), 'decide-group-change', resource), false);
});

test('a starosta cannot edit their own group assignment', () => {
  const resource = { edit: { studentUserId: 'u-caller', groups: [{ groupId: 'g-1' }] } };
  assert.equal(can(callerOf('starosta'), 'edit-group-assignments', resource), false);
});

test('an edit with one group out of scope is denied', () => {
  const resource = {
    edit: { studentUserId: 'u-other', groups: [{ groupId: 'g-1' }, { groupId: 'g-2' }] },
  };
  assert.equal(can(callerOf('starosta'), 'edit-group-assignments', resource), false);
});

test('an edit with an empty group list is denied', () => {
  const resource = { edit: { studentUserId: 'u-other', groups: [] } };
  assert.equal(can(callerOf('starosta'), 'edit-group-assignments', resource), false);
});

test('an empty class group list is denied for propose-room-change', () => {
  assert.equal(can(callerOf('starosta'), 'propose-room-change', { class: { groups: [] } }), false);
});

test('one in-scope group among several is enough to propose a room change', () => {
  const resource = { class: { groups: [{ groupId: 'g-2' }, { groupId: 'g-1' }] } };
  assert.equal(can(callerOf('starosta'), 'propose-room-change', resource), true);
});

test('a cohort scope covers a group with a matching cohortId', () => {
  const caller = callerOf('starosta', { scopeGroupIds: [], scopeCohortIds: ['c-1'] });
  const resource = { class: { groups: [{ groupId: 'g-7', cohortId: 'c-1' }] } };
  assert.equal(can(caller, 'propose-room-change', resource), true);
});

test('a cohort scope does not cover a group with another cohortId', () => {
  const caller = callerOf('starosta', { scopeGroupIds: [], scopeCohortIds: ['c-1'] });
  const resource = { class: { groups: [{ groupId: 'g-7', cohortId: 'c-2' }] } };
  assert.equal(can(caller, 'propose-room-change', resource), false);
});

test('a group without cohortId is not covered by a cohort scope', () => {
  const caller = callerOf('starosta', { scopeGroupIds: [], scopeCohortIds: ['c-1'] });
  for (const cohortId of [undefined, null]) {
    const resource = { class: { groups: [{ groupId: 'g-7', cohortId }] } };
    assert.equal(can(caller, 'propose-room-change', resource), false);
  }
});

test('missing scope arrays count as empty', () => {
  const caller = callerOf('starosta', { scopeGroupIds: undefined, scopeCohortIds: null });
  const resource = { class: { groups: [{ groupId: 'g-1', cohortId: 'c-1' }] } };
  assert.equal(can(caller, 'propose-room-change', resource), false);
});

test('unknown action strings are denied for every role', () => {
  const unknown = [
    'constructor',
    'toString',
    '__proto__',
    'hasOwnProperty',
    'valueOf',
    'prototype',
    '',
    'IMPORT-PLAN',
    ' import-plan',
    'delete-everything',
  ];
  for (const role of ROLES) {
    for (const action of unknown) {
      assert.equal(can(callerOf(role), action, owningResource('read-own-plan')), false);
      assert.equal(can(callerOf(role), action), false);
    }
  }
});

test('an unknown role is denied every action', () => {
  const stranger = { ...callerOf('student'), role: 'superuser' } as unknown as Caller;
  const noRole = { ...callerOf('student'), role: undefined } as unknown as Caller;
  for (const action of Object.keys(MATRIX)) {
    assert.equal(can(stranger, action, owningResource(action)), false);
    assert.equal(can(noRole, action, owningResource(action)), false);
  }
});

test('an inherited property name is not an action id', () => {
  for (const name of ['constructor', 'toString', '__proto__', 'hasOwnProperty']) {
    assert.equal(isActionId(name), false);
  }
  assert.equal(isActionId('import-plan'), true);
  assert.equal(isActionId(undefined), false);
});

test('the literal matrix gives the starosta every student allow', () => {
  for (const [action, cells] of Object.entries(MATRIX)) {
    if (cells[0] === 'deny') continue;
    assert.notEqual(cells[1], 'deny', action);
  }
});

test('can with a null caller is false for every action', () => {
  for (const action of Object.keys(MATRIX)) {
    assert.equal(can(null as unknown as Caller, action, owningResource(action)), false);
    assert.equal(can(undefined as unknown as Caller, action), false);
  }
});

test('the module action ids equal exactly the literal action ids', () => {
  assert.deepEqual([...ACTION_IDS].sort(), Object.keys(MATRIX).sort());
});

test('the module role list equals the literal role list', () => {
  assert.deepEqual([...MODULE_ROLES], [...ROLES]);
});

test('cellFor returns the literal matrix cell for every action and role', () => {
  for (const [action, cells] of Object.entries(MATRIX)) {
    ROLES.forEach((role, index) => {
      assert.equal(cellFor(action, role), cells[index], `${action} ${role}`);
    });
  }
});

test('cellFor denies an unknown action, an unknown role and inherited names', () => {
  for (const action of ['constructor', '__proto__', 'toString', 'nope', '', undefined, 7]) {
    for (const role of ROLES) assert.equal(cellFor(action, role), 'deny');
  }
  for (const role of ['superuser', 'constructor', '__proto__', '', undefined, null]) {
    for (const action of Object.keys(MATRIX)) assert.equal(cellFor(action, role), 'deny');
  }
});

test('requiresOwnership is true exactly for actions with an allow-if-owner cell', () => {
  for (const [action, cells] of Object.entries(MATRIX)) {
    assert.equal(requiresOwnership(action), cells.includes('allow-if-owner'), action);
  }
  for (const action of ['constructor', '__proto__', 'nope', '', undefined]) {
    assert.equal(requiresOwnership(action), false);
  }
});

test('isRole accepts exactly the four effective roles', () => {
  for (const role of ROLES) assert.equal(isRole(role), true);
  for (const value of ['superuser', 'constructor', '__proto__', '', undefined, null, 1]) {
    assert.equal(isRole(value), false);
  }
});

test('roleListAllows accepts a listed role and rejects an unlisted, unknown or malformed one', () => {
  assert.equal(roleListAllows(['lecturer', 'admin'], 'admin'), true);
  assert.equal(roleListAllows(['lecturer', 'admin'], 'student'), false);
  assert.equal(roleListAllows(['constructor'], 'constructor'), false);
  assert.equal(roleListAllows('admin', 'admin'), false);
  assert.equal(roleListAllows(undefined, 'admin'), false);
});
