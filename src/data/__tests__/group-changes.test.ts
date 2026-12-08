import { describe, expect, test } from '@jest/globals';

import { MOCK_PLAN_COHORTS } from '@/data/mock-plan-groups';

import {
  CANCEL_ERROR_MESSAGE,
  cancelOutcome,
  canSendRequest,
  changeLabel,
  formatRequestDate,
  groupBadge,
  groupDescription,
  groupScreenEyebrow,
  groupsNote,
  kindOptions,
  myGroupDescription,
  newGroupLabel,
  normalizeReason,
  optionLabel,
  pendingNote,
  pendingRequestsLabel,
  peopleCount,
  REASON_MAX_LENGTH,
  requestStatusLabel,
  requestStatusTone,
  sendErrorMessage,
  sendOutcome,
  splitRequests,
  syncedUser,
  waitingForStarosta,
} from '@/data/group-changes';
import { type GroupChoice, INITIAL_CHOICE } from '@/data/groups';
import type { AuthUser } from '@/services/auth-types';
import type { GroupChangeRequest, GroupInfo } from '@/services/group-changes-types';

function request(overrides: Partial<GroupChangeRequest>): GroupChangeRequest {
  return {
    id: 'r-x',
    studentId: 's-1',
    studentName: 'Adam Kowal',
    deanGroup: 'GL1',
    kind: 'lab',
    fromGroup: 'L3',
    toGroup: 'L4',
    reason: null,
    status: 'pending',
    createdAt: new Date(2026, 10, 1, 9).toISOString(),
    decidedBy: null,
    decidedAt: null,
    ...overrides,
  };
}

describe('peopleCount', () => {
  test('uses the Polish plural forms', () => {
    expect(peopleCount(1)).toBe('1 osoba');
    expect(peopleCount(2)).toBe('2 osoby');
    expect(peopleCount(5)).toBe('5 osób');
    expect(peopleCount(12)).toBe('12 osób');
    expect(peopleCount(22)).toBe('22 osoby');
    expect(peopleCount(31)).toBe('31 osób');
    expect(peopleCount(62)).toBe('62 osoby');
  });
});

describe('pendingRequestsLabel', () => {
  test('describes the waiting requests with the Polish plural forms', () => {
    expect(pendingRequestsLabel(0)).toBe('Brak nowych próśb o zmianę grupy');
    expect(pendingRequestsLabel(1)).toBe('1 prośba o zmianę grupy czeka');
    expect(pendingRequestsLabel(2)).toBe('2 prośby o zmianę grupy czekają');
    expect(pendingRequestsLabel(5)).toBe('5 próśb o zmianę grupy czeka');
    expect(pendingRequestsLabel(12)).toBe('12 próśb o zmianę grupy czeka');
    expect(pendingRequestsLabel(22)).toBe('22 prośby o zmianę grupy czekają');
  });
});

describe('groupDescription', () => {
  const group = (overrides: Partial<GroupInfo>): GroupInfo => ({
    code: 'GL1',
    kind: 'dean',
    name: 'Grupa dziekańska GL1',
    parentCode: null,
    size: 62,
    capacity: null,
    ...overrides,
  });

  test('describes each kind of group as in the prototype', () => {
    expect(groupDescription(group({}))).toBe('Wykłady i ćwiczenia · 62 osoby');
    expect(groupDescription(group({ code: 'L3', kind: 'lab', parentCode: 'GL1', size: 16, capacity: 16 }))).toBe(
      'Podgrupa GL1 · 16 osób',
    );
    expect(groupDescription(group({ code: 'C2', kind: 'exercise', parentCode: 'GL1', size: 31, capacity: 32 }))).toBe(
      'Podgrupa GL1 · 31 osób',
    );
    expect(groupDescription(group({ code: 'B2', kind: 'language', size: 18 }))).toBe('Lektorat · 18 osób');
  });
});

describe('groups picked from the imported plan', () => {
  const planChoice: GroupChoice = {
    field: 'Informatyka, I st. sem. 1',
    deanGroup: 'GL3',
    lab: 'GL3',
    exercise: 'C2',
    plan: {
      cohortId: 'inf:i-st-sem-1',
      groups: [
        { code: 'GL3', kind: 'lab', label: 'GL3' },
        { code: 'C2', kind: 'exercise', label: 'C2 (GL3+GL4)' },
      ],
    },
  };
  const info = (code: string, kind: GroupInfo['kind']): GroupInfo => ({
    code,
    kind,
    name: code,
    parentCode: null,
    size: 0,
    capacity: null,
  });

  test('rows show the group as written in the plan instead of demo sizes', () => {
    expect(myGroupDescription(planChoice, info('C2', 'exercise'))).toBe('W planie: C2 (GL3+GL4)');
  });

  test('demo choices keep the prototype descriptions', () => {
    expect(myGroupDescription(INITIAL_CHOICE, { ...info('L3', 'lab'), parentCode: 'GL1', size: 16 })).toBe(
      'Podgrupa GL1 · 16 osób',
    );
  });

  test('badges keep short codes and shorten the long ones from the plan', () => {
    expect(['GL1', 'L3', 'B2', 'J5'].map(groupBadge)).toEqual(['GL1', 'L3', 'B2', 'J5']);
    expect(groupBadge('C1 (GL3+GL2)')).toBe('C1');
    expect(groupBadge('grupa 11')).toBe('11');
  });

  test('badges tell apart the groups of one cohort and fit the round badge', () => {
    expect(['grupa 11 S', 'grupa 12 S', '13 S'].map(groupBadge)).toEqual(['11 S', '12 S', '13 S']);
    expect(['CY_GL1', 'CY_C2', 'SIRR_GL1', 'SIRR_GL', 'SIRR_C'].map(groupBadge)).toEqual(['GL1', 'C2', 'GL1', 'GL', 'C']);
    expect(groupBadge('Modelowanie Mat')).toBe('MM');
    expect(groupBadge('Mat Finanse i Ekon.')).toBe('MFIE');
  });

  test('every group of the imported plans gets a badge of at most four characters', () => {
    const codes = MOCK_PLAN_COHORTS.flatMap((cohort) => cohort.groups.map((group) => group.code));
    expect(codes.map(groupBadge).filter((badge) => badge.length > 4)).toEqual([]);
  });
});

describe('groupScreenEyebrow', () => {
  test('joins the field, level, year and semester', () => {
    expect(groupScreenEyebrow('Informatyka, I st., rok 2', 'sem. zimowy')).toBe('Informatyka I st. · rok 2 · sem. zimowy');
    expect(groupScreenEyebrow('Teleinformatyka, I st., rok 2', 'sem. zimowy')).toBe(
      'Teleinformatyka I st. · rok 2 · sem. zimowy',
    );
  });

  test('shows only the semester without a field', () => {
    expect(groupScreenEyebrow(null, 'sem. zimowy')).toBe('sem. zimowy');
  });
});

describe('form labels', () => {
  test('the changeable groups are the current lab and exercises', () => {
    expect(kindOptions(INITIAL_CHOICE)).toEqual([
      { value: 'lab', label: 'Laboratoria L3' },
      { value: 'exercise', label: 'Ćwiczenia C2' },
    ]);
  });

  test('the new group label follows the kind', () => {
    expect(newGroupLabel('lab')).toBe('Nowa grupa laboratoryjna');
    expect(newGroupLabel('exercise')).toBe('Nowa grupa ćwiczeniowa');
  });

  test('an option shows its seats or that it is full', () => {
    expect(optionLabel({ code: 'L2', size: 15, capacity: 16, full: false })).toBe('L2 · 15/16');
    expect(optionLabel({ code: 'L1', size: 16, capacity: 16, full: true })).toBe('L1 · pełna');
  });
});

describe('request labels', () => {
  test('a change reads as the kind with both codes', () => {
    expect(changeLabel({ kind: 'lab', fromGroup: 'L3', toGroup: 'L4' })).toBe('Laboratoria L3 → L4');
    expect(changeLabel({ kind: 'exercise', fromGroup: 'C2', toGroup: 'C1' })).toBe('Ćwiczenia C2 → C1');
  });

  test('each status has a label and a tone', () => {
    expect(requestStatusLabel('pending')).toBe('Czeka na starostę');
    expect(requestStatusLabel('accepted')).toBe('Zatwierdzona');
    expect(requestStatusLabel('rejected')).toBe('Odrzucona');
    expect(requestStatusLabel('cancelled')).toBe('Anulowana');
    expect(requestStatusTone('pending')).toBe('warning');
    expect(requestStatusTone('accepted')).toBe('success');
    expect(requestStatusTone('rejected')).toBe('danger');
    expect(requestStatusTone('cancelled')).toBe('info');
  });

  test('dates show the day and the month in the genitive', () => {
    expect(formatRequestDate(new Date(2026, 9, 20, 12).toISOString())).toBe('20 października');
    expect(formatRequestDate(new Date(2026, 0, 3, 12).toISOString())).toBe('3 stycznia');
  });
});

describe('normalizeReason', () => {
  test('blank reasons become null', () => {
    expect(normalizeReason('   ')).toBeNull();
  });

  test('reasons are trimmed and cut to the limit', () => {
    expect(normalizeReason('  Kolizja  ')).toBe('Kolizja');
    expect(normalizeReason('a'.repeat(250))).toHaveLength(REASON_MAX_LENGTH);
    expect(REASON_MAX_LENGTH).toBe(200);
  });
});

describe('canSendRequest', () => {
  test('needs a new group, no request in flight and a starosta', () => {
    expect(canSendRequest({ toGroup: null, sending: false, hasStarosta: true })).toBe(false);
    expect(canSendRequest({ toGroup: 'L4', sending: true, hasStarosta: true })).toBe(false);
    expect(canSendRequest({ toGroup: 'L4', sending: false, hasStarosta: false })).toBe(false);
    expect(canSendRequest({ toGroup: 'L4', sending: false, hasStarosta: true })).toBe(true);
  });
});

describe('splitRequests', () => {
  test('separates the pending request from the decided history and drops cancelled ones', () => {
    const pending = request({ id: 'p' });
    const cancelled = request({ id: 'c', status: 'cancelled', decidedAt: new Date(2026, 10, 2).toISOString() });
    const rejected = request({ id: 'r', status: 'rejected', decidedAt: new Date(2026, 9, 20).toISOString() });
    const accepted = request({ id: 'a', status: 'accepted', decidedAt: new Date(2026, 9, 25).toISOString() });

    const result = splitRequests([pending, cancelled, rejected, accepted]);

    expect(result.pending?.id).toBe('p');
    expect(result.history.map((item) => item.id)).toEqual(['a', 'r']);
  });

  test('without a pending request the form is shown', () => {
    expect(splitRequests([]).pending).toBeNull();
  });
});

describe('waitingForStarosta', () => {
  test('counts pending requests of other people only', () => {
    const requests = [
      request({ id: '1', studentId: 's-1' }),
      request({ id: '2', studentId: 's-2' }),
      request({ id: '3', studentId: 'u-4' }),
      request({ id: '4', studentId: 's-3', status: 'rejected' }),
    ];
    expect(waitingForStarosta(requests, 'u-4')).toBe(2);
  });
});

describe('notes', () => {
  test('the groups note names the starosta', () => {
    expect(groupsNote('Marek Zieliński')).toBe(
      'Grupy pochodzą z planu wgranego przez administratora i z Twojego wyboru przy pierwszym logowaniu. Każdą zmianę zatwierdza starosta: Marek Zieliński.',
    );
    expect(groupsNote(null)).toBe(
      'Grupy pochodzą z planu wgranego przez administratora i z Twojego wyboru przy pierwszym logowaniu.',
    );
  });

  test('the pending note keeps the student in the current group', () => {
    expect(pendingNote(request({}))).toBe(
      'Do decyzji starosty zostajesz w L3, a Twój plan się nie zmienia. Dostaniesz powiadomienie o decyzji.',
    );
  });

  test('send errors have Polish messages', () => {
    expect(sendErrorMessage('request-pending')).toBe('Masz już prośbę, która czeka na starostę.');
    expect(sendErrorMessage('invalid-target')).toBe('Wybierz inną grupę.');
    expect(sendErrorMessage('no-starosta')).toBe('Twoja grupa nie ma jeszcze starosty.');
    expect(sendErrorMessage('group-full')).toBe('Nie udało się wysłać prośby. Spróbuj ponownie.');
  });
});

describe('request outcomes', () => {
  test('a send that throws reports unavailable with the generic message', async () => {
    const outcome = await sendOutcome(() => Promise.reject(new Error('network')));
    expect(outcome).toBe('unavailable');
    expect(sendErrorMessage('unavailable')).toBe('Nie udało się wysłać prośby. Spróbuj ponownie.');
  });

  test('a send passes the service error through and succeeds with null', async () => {
    await expect(sendOutcome(async () => ({ ok: false, error: 'request-pending' }))).resolves.toBe('request-pending');
    await expect(sendOutcome(async () => ({ ok: true, value: request({}) }))).resolves.toBeNull();
  });

  test('a cancel succeeds only with an ok result', async () => {
    await expect(cancelOutcome(() => Promise.reject(new Error('network')))).resolves.toBe(false);
    await expect(cancelOutcome(async () => ({ ok: false, error: 'not-pending' }))).resolves.toBe(false);
    await expect(cancelOutcome(async () => ({ ok: true, value: request({ status: 'cancelled' }) }))).resolves.toBe(true);
    expect(CANCEL_ERROR_MESSAGE).toBe('Nie udało się anulować prośby. Spróbuj ponownie.');
  });
});

describe('syncedUser', () => {
  const user: AuthUser = {
    id: 'u-1',
    role: 'student',
    name: 'Kasia Wiśniewska',
    email: 'kasia.w@student.pk.edu.pl',
    field: 'Informatyka, I st., rok 2',
    groups: { ...INITIAL_CHOICE },
  };

  test('the same groups leave the session alone', () => {
    expect(syncedUser(user, { ...INITIAL_CHOICE })).toBeNull();
  });

  test('changed groups give a new user and keep the original', () => {
    const next = syncedUser(user, { ...INITIAL_CHOICE, lab: 'L4' });
    expect(next).not.toBeNull();
    expect(next?.groups?.lab).toBe('L4');
    expect(next?.name).toBe('Kasia Wiśniewska');
    expect(next?.email).toBe(user.email);
    expect(user.groups?.lab).toBe('L3');
  });

  test('a session without groups is filled in', () => {
    expect(syncedUser({ ...user, groups: null }, { ...INITIAL_CHOICE })?.groups).toEqual(INITIAL_CHOICE);
  });
});
