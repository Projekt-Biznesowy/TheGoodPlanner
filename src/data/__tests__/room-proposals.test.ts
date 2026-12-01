import { describe, expect, test } from '@jest/globals';

import {
  countPendingProposals,
  decideProposal,
  formatRoomTransition,
  formatSeatsCount,
  pendingProposalsLabel,
  pendingProposalsSubtitle,
  PROPOSALS_INFO_NOTE,
  proposalScopeLabel,
  proposalStatusMeta,
  proposalToChangeNotice,
  proposalToSubmitChangeInput,
  splitProposalsByStatus,
} from '@/data/room-proposals';
import type { RoomProposal, RoomProposalStatus } from '@/services/room-proposals-types';

const at = (year: number, month: number, day: number, hour = 12, minute = 0) =>
  new Date(year, month - 1, day, hour, minute);

const DECIDED_AT = at(2026, 11, 27, 9, 0).toISOString();

function proposal(
  id: string,
  groupCode: string,
  status: RoomProposalStatus = 'pending',
  decidedAt: string | null = status === 'pending' ? null : DECIDED_AT,
  overrides: Partial<RoomProposal> = {},
): RoomProposal {
  return {
    id,
    studentClassId: null,
    lecturerClassId: 'lect-gl7',
    scope: 'occurrence',
    classOccurrenceId: 'occ-1',
    classSeriesId: null,
    classTitle: 'Bazy danych',
    classKind: 'lab',
    scheduleLabel: 'Pn 10:15–11:45',
    dateLabel: 'Poniedziałek 9.11 · 10:15–11:45',
    groupCode,
    proposedBy: 'u-4',
    proposerName: 'Ola Mróz',
    currentRoom: '2.14',
    proposedRoom: '3.12',
    proposedRoomSeats: 20,
    reason: 'Większa pracownia',
    status,
    createdAt: at(2026, 11, 27, 7, 40).toISOString(),
    decidedBy: status === 'pending' ? null : 'u-2',
    decidedAt,
    ...overrides,
  };
}

describe('countPendingProposals', () => {
  test('counts only proposals with pending status', () => {
    const items = [proposal('rp-1', 'GL1', 'pending'), proposal('rp-2', 'GL7', 'accepted')];
    expect(countPendingProposals(items)).toBe(1);
  });

  test('returns zero when all proposals are decided or the list is empty', () => {
    expect(countPendingProposals([proposal('rp-1', 'GL1', 'accepted'), proposal('rp-2', 'GL7', 'rejected')])).toBe(0);
    expect(countPendingProposals([])).toBe(0);
  });
});

describe('decideProposal', () => {
  const decisionTime = at(2026, 11, 27, 13, 15);

  test('accepting one of two waiting proposals lowers the pending count to one', () => {
    const initial = [proposal('rp-1', 'GL1'), proposal('rp-2', 'GL7')];
    const next = decideProposal(initial, 'rp-1', 'accepted', decisionTime, 'u-2');

    expect(countPendingProposals(next)).toBe(1);
    expect(next.find((item) => item.id === 'rp-1')?.status).toBe('accepted');
    expect(next.find((item) => item.id === 'rp-1')?.decidedBy).toBe('u-2');
    expect(next.find((item) => item.id === 'rp-1')?.decidedAt).toBe(decisionTime.toISOString());
    expect(next.find((item) => item.id === 'rp-2')?.status).toBe('pending');
  });

  test('rejecting one of two waiting proposals lowers the pending count to one', () => {
    const initial = [proposal('rp-1', 'GL1'), proposal('rp-2', 'GL7')];
    const next = decideProposal(initial, 'rp-2', 'rejected', decisionTime);

    expect(countPendingProposals(next)).toBe(1);
    expect(next.find((item) => item.id === 'rp-2')?.status).toBe('rejected');
    expect(next.find((item) => item.id === 'rp-2')?.decidedAt).toBe(decisionTime.toISOString());
  });

  test('deciding both waiting proposals lowers the pending count to zero', () => {
    const initial = [proposal('rp-1', 'GL1'), proposal('rp-2', 'GL7')];
    const afterFirst = decideProposal(initial, 'rp-1', 'accepted', decisionTime);
    const afterSecond = decideProposal(afterFirst, 'rp-2', 'rejected', at(2026, 11, 27, 13, 20));

    expect(countPendingProposals(afterSecond)).toBe(0);
  });

  test('deciding an already decided proposal keeps its original status and decision time', () => {
    const initial = [proposal('rp-1', 'GL1', 'accepted', DECIDED_AT)];
    const next = decideProposal(initial, 'rp-1', 'rejected', decisionTime);

    expect(next[0].status).toBe('accepted');
    expect(next[0].decidedAt).toBe(DECIDED_AT);
  });

  test('unknown proposal id leaves the list unchanged', () => {
    const initial = [proposal('rp-1', 'GL1')];
    const next = decideProposal(initial, 'missing', 'accepted', decisionTime);

    expect(next).toEqual(initial);
  });

  test('does not mutate the input list or items', () => {
    const initial = [proposal('rp-1', 'GL1'), proposal('rp-2', 'GL7')];
    decideProposal(initial, 'rp-1', 'accepted', decisionTime);

    expect(countPendingProposals(initial)).toBe(2);
    expect(initial[0].status).toBe('pending');
    expect(initial[0].decidedAt).toBeNull();
  });
});

describe('splitProposalsByStatus', () => {
  test('separates pending and decided proposals while preserving order', () => {
    const items = [
      proposal('rp-1', 'GL1', 'accepted'),
      proposal('rp-2', 'GL7', 'pending'),
      proposal('rp-3', 'GL3', 'rejected'),
    ];
    const split = splitProposalsByStatus(items);
    expect(split.pending.map((item) => item.id)).toEqual(['rp-2']);
    expect(split.decided.map((item) => item.id)).toEqual(['rp-1', 'rp-3']);
  });
});

describe('pendingProposalsSubtitle', () => {
  test('formats two waiting groups matching the prototype copy', () => {
    const items = [proposal('rp-1', 'GL1'), proposal('rp-2', 'GL7')];
    expect(pendingProposalsSubtitle(items)).toBe('Od starostów GL1 i GL7 · decydujesz Ty');
  });

  test('formats one waiting group in singular form', () => {
    const items = [proposal('rp-1', 'GL1', 'accepted'), proposal('rp-2', 'GL7', 'pending')];
    expect(pendingProposalsSubtitle(items)).toBe('Od starosty GL7 · decydujesz Ty');
  });

  test('formats three waiting groups with a comma and conjunction', () => {
    const items = [proposal('rp-1', 'GL1'), proposal('rp-2', 'GL7'), proposal('rp-3', 'GL3')];
    expect(pendingProposalsSubtitle(items)).toBe('Od starostów GL1, GL7 i GL3 · decydujesz Ty');
  });

  test('deduplicates repeated group codes across pending proposals', () => {
    const items = [proposal('rp-1', 'GL1'), proposal('rp-2', 'GL1')];
    expect(pendingProposalsSubtitle(items)).toBe('Od starosty GL1 · decydujesz Ty');
  });

  test('returns empty-state copy when no proposals are pending', () => {
    expect(pendingProposalsSubtitle([proposal('rp-1', 'GL1', 'accepted')])).toBe('Brak oczekujących propozycji');
    expect(pendingProposalsSubtitle([])).toBe('Brak oczekujących propozycji');
  });
});

describe('pendingProposalsLabel', () => {
  test('uses Polish plural rules for counts', () => {
    expect(pendingProposalsLabel(0)).toBe('Brak oczekujących propozycji');
    expect(pendingProposalsLabel(1)).toBe('1 oczekująca propozycja');
    expect(pendingProposalsLabel(2)).toBe('2 oczekujące propozycje');
    expect(pendingProposalsLabel(4)).toBe('4 oczekujące propozycje');
    expect(pendingProposalsLabel(5)).toBe('5 oczekujących propozycji');
    expect(pendingProposalsLabel(12)).toBe('12 oczekujących propozycji');
    expect(pendingProposalsLabel(22)).toBe('22 oczekujące propozycje');
  });
});

describe('formatting and status helpers', () => {
  test('formats seats and room transitions with Polish plural rules', () => {
    expect(formatSeatsCount(1)).toBe('1 miejsce');
    expect(formatSeatsCount(3)).toBe('3 miejsca');
    expect(formatSeatsCount(20)).toBe('20 miejsc');
    expect(formatSeatsCount(22)).toBe('22 miejsca');
    expect(formatRoomTransition({ currentRoom: '2.14', proposedRoom: '3.12', proposedRoomSeats: 20 })).toBe(
      '2.14 → 3.12 · 20 miejsc',
    );
    expect(formatRoomTransition({ currentRoom: '2.14', proposedRoom: '3.12', proposedRoomSeats: null })).toBe(
      '2.14 → 3.12',
    );
  });

  test('resolves status labels and tones for lecturer and starosta perspectives', () => {
    expect(proposalStatusMeta('pending', 'lecturer')).toEqual({ label: 'Czeka na Ciebie', tone: 'warning' });
    expect(proposalStatusMeta('pending', 'starosta')).toEqual({ label: 'Oczekuje', tone: 'warning' });
    expect(proposalStatusMeta('accepted', 'lecturer')).toEqual({ label: 'Przyjęta', tone: 'success' });
    expect(proposalStatusMeta('rejected', 'starosta')).toEqual({ label: 'Odrzucona', tone: 'danger' });
    expect(proposalScopeLabel('occurrence')).toBe('Tylko ten termin');
    expect(proposalScopeLabel('series')).toBe('Cała seria');
    expect(PROPOSALS_INFO_NOTE).toContain('Starosta tylko proponuje');
  });
});

describe('change notice conversion', () => {
  test('builds a SCRUM-38 ChangeNotice when studentClassId is present', () => {
    const item = proposal('rp-1', 'GL1', 'pending', null, {
      studentClassId: 'mon-2',
      lecturerClassId: 'lect-gl1-l3',
      scope: 'series',
      proposedRoom: '3.12',
      reason: 'Większa sala',
    });

    expect(proposalToChangeNotice(item)).toEqual({
      classId: 'mon-2',
      kind: 'room',
      scope: 'series',
      room: '3.12',
      comment: 'Większa sala',
    });

    expect(proposalToSubmitChangeInput(item)).toEqual({
      classId: 'lect-gl1-l3',
      kind: 'room',
      scope: 'series',
      room: '3.12',
      comment: 'Większa sala',
    });
  });

  test('returns null ChangeNotice when proposal targets a group outside the demo student plan', () => {
    const item = proposal('rp-2', 'GL7', 'pending', null, { studentClassId: null });
    expect(proposalToChangeNotice(item)).toBeNull();
    expect(proposalToSubmitChangeInput(item).classId).toBe('lect-gl7');
  });
});
