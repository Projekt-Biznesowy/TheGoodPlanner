import { describe, expect, test } from '@jest/globals';

import { INITIAL_CHOICE } from '@/data/groups';
import { buildSeedRequests, SEED_MEMBERS } from '@/data/mock-group-changes';
import {
  decisionErrorMessage,
  decisionLabel,
  isOwnRequest,
  keepsCardAfter,
  labMembers,
  moveErrorMessage,
  moveTargets,
  nextErrors,
  reloadsAfter,
  occupancyLine,
  pendingCount,
  reasonText,
  requestTimeLabel,
  shownLab,
  shownRequests,
  subgroupSeats,
  type SubgroupSeats,
} from '@/data/starosta-panel';
import { createGroupChangesMock } from '@/services/group-changes-mock';
import type { GroupChangeRequest, GroupChangesUser } from '@/services/group-changes-types';

const NOW = new Date(2026, 11, 1, 10, 0);
const marek: GroupChangesUser = { id: 'u-4', role: 'starosta', name: 'Marek Zieliński', groups: { ...INITIAL_CHOICE } };

async function seats(): Promise<SubgroupSeats> {
  const result = await createGroupChangesMock({ delayMs: 0, now: () => NOW }).getMyGroups(marek);
  if (!result.ok) {
    throw new Error(result.error);
  }
  return subgroupSeats(result.value);
}

describe('request time', () => {
  test('a request from today shows the time', () => {
    expect(requestTimeLabel(new Date(2026, 11, 1, 8, 40).toISOString(), NOW)).toBe('dziś, 8:40');
  });

  test('around midnight the local day decides', () => {
    const justAfterMidnight = new Date(2026, 11, 2, 0, 10);

    expect(requestTimeLabel(new Date(2026, 11, 1, 23, 50).toISOString(), justAfterMidnight)).toBe('wczoraj');
    expect(requestTimeLabel(new Date(2026, 11, 2, 0, 5).toISOString(), justAfterMidnight)).toBe('dziś, 0:05');
  });

  test('an older request shows the date', () => {
    expect(requestTimeLabel(new Date(2026, 9, 18, 12, 0).toISOString(), NOW)).toBe('18 października');
  });
});

describe('seats', () => {
  test('every subgroup of the dean group has its seats', async () => {
    expect(await seats()).toEqual({
      L1: { size: 16, capacity: 16 },
      L2: { size: 15, capacity: 16 },
      L3: { size: 16, capacity: 16 },
      L4: { size: 15, capacity: 16 },
      C1: { size: 31, capacity: 32 },
      C2: { size: 31, capacity: 32 },
    });
  });

  test('the target line shows the occupancy and a full group', async () => {
    const all = await seats();

    expect(occupancyLine({ toGroup: 'L3' }, all)).toEqual({ text: 'L3: 16 z 16 miejsc zajętych', full: true });
    expect(occupancyLine({ toGroup: 'L4' }, all)).toEqual({ text: 'L4: 15 z 16 miejsc zajętych', full: false });
    expect(occupancyLine({ toGroup: 'L9' }, all)).toEqual({ text: '', full: false });
  });

  test('move targets leave out the current subgroup and mark full ones', async () => {
    expect(moveTargets(['L1', 'L2', 'L3', 'L4'], 'L3', await seats())).toEqual([
      { code: 'L1', full: true },
      { code: 'L2', full: false },
      { code: 'L4', full: false },
    ]);
  });
});

describe('texts', () => {
  test('the reason is quoted or replaced', () => {
    expect(reasonText('Kolizja z pracą w czwartki.')).toBe('„Kolizja z pracą w czwartki.”');
    expect(reasonText(null)).toBe('Bez podanego powodu.');
  });

  test('a decision has its status line', () => {
    expect(decisionLabel('accepted')).toBe('Zatwierdzona · student ma nowy plan');
    expect(decisionLabel('rejected')).toBe('Odrzucona · student dostał informację');
  });

  test('a refused decision explains why', () => {
    expect(decisionErrorMessage('group-full', 'L3')).toBe('Brak miejsc w L3. Przenieś kogoś z L3 albo odrzuć prośbę.');
    expect(decisionErrorMessage('own-request', 'L3')).toBe('Nie możesz rozpatrzyć własnej prośby.');
    expect(decisionErrorMessage('not-pending', 'L3')).toBe('Ta prośba jest już rozpatrzona.');
    expect(decisionErrorMessage('invalid-target', 'L3')).toBe('Student zmienił już grupę, prośba jest nieaktualna.');
    expect(decisionErrorMessage('not-allowed', 'L3')).toBe('Ta prośba nie dotyczy Twojej grupy.');
    expect(decisionErrorMessage('network', 'L3')).toBe('Nie udało się zapisać decyzji. Spróbuj ponownie.');
  });

  test('a refused move explains why', () => {
    expect(moveErrorMessage('group-full', 'L4')).toBe('Brak miejsc w L4.');
    expect(moveErrorMessage('own-request', 'L4')).toBe('Nie możesz przenieść siebie.');
    expect(moveErrorMessage('network', 'L4')).toBe('Nie udało się przenieść studenta. Spróbuj ponownie.');
  });
});

describe('requests on the panel', () => {
  const seed = buildSeedRequests(NOW);

  test('the starosta recognises their own request', () => {
    const own: GroupChangeRequest = { ...seed[2], id: 'r-9', studentId: 'u-4', studentName: 'Marek Zieliński' };

    expect(isOwnRequest(own, 'u-4')).toBe(true);
    expect(isOwnRequest(seed[2], 'u-4')).toBe(false);
  });

  test('pending requests and those decided in this visit are shown, newest first', () => {
    const afterDecision = seed.map((request) => (request.id === 'r-2' ? { ...request, status: 'accepted' as const } : request));
    const newestFirst = [...afterDecision].sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    expect(shownRequests(newestFirst, ['r-2']).map((request) => request.id)).toEqual(['r-3', 'r-2']);
    expect(pendingCount(newestFirst, 'u-4')).toBe(1);
  });

  test('a waiting request of the starosta is not counted, as on the Grupa tab', () => {
    const own: GroupChangeRequest = { ...seed[2], id: 'r-9', studentId: 'u-4', studentName: 'Marek Zieliński' };

    expect(pendingCount([...seed, own], 'u-4')).toBe(2);
  });
});

describe('subgroup members', () => {
  test('a lab subgroup lists its people alphabetically', () => {
    expect(labMembers(SEED_MEMBERS, 'L3').map((member) => member.name)).toEqual([
      'Julia Mazur',
      'Kasia Wiśniewska',
      'Marek Zieliński',
      'Paweł Nowicki',
      'Tomek Zając',
    ]);
  });
});

describe('after an action', () => {
  test('a success clears every message, so a freed seat no longer shows the old one', () => {
    const errors = { 'r-3': 'Brak miejsc w L3. Przenieś kogoś z L3 albo odrzuć prośbę.' };

    expect(nextErrors(errors, 's-7', null)).toEqual({});
  });

  test('a refusal sets the message of that request or person', () => {
    expect(nextErrors({}, 'r-3', 'Brak miejsc w L3.')).toEqual({ 'r-3': 'Brak miejsc w L3.' });
  });

  test('every refusal from the service refreshes the data, a lost connection does not', () => {
    expect(reloadsAfter('group-full')).toBe(true);
    expect(reloadsAfter('not-pending')).toBe(true);
    expect(reloadsAfter('invalid-target')).toBe(true);
    expect(reloadsAfter('network')).toBe(false);
  });

  test('a request decided elsewhere stays on screen with its message', () => {
    expect(keepsCardAfter('not-pending')).toBe(true);
    expect(keepsCardAfter('group-full')).toBe(false);
  });

  test('a move of a person who changed group cannot be retried', () => {
    expect(moveErrorMessage('invalid-target', 'L4')).toBe('Ta osoba jest już w innej podgrupie.');
    expect(moveErrorMessage('not-allowed', 'L4')).toBe('Ta osoba nie należy do Twojej grupy.');
  });
});

describe('shown subgroup', () => {
  const codes = ['L1', 'L2', 'L3', 'L4'];

  test('a picked subgroup of the group is shown', () => {
    expect(shownLab('L2', codes, 'L3')).toBe('L2');
  });

  test('without a pick the own lab of the starosta is shown', () => {
    expect(shownLab(null, codes, 'L3')).toBe('L3');
  });

  test('a pick from another group falls back to the own lab, then the first one', () => {
    expect(shownLab('L7', codes, 'L3')).toBe('L3');
    expect(shownLab('L7', codes, 'L9')).toBe('L1');
    expect(shownLab(null, [], undefined)).toBe('');
  });
});
