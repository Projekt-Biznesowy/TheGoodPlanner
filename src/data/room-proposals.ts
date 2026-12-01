import type { StatusTone } from '@/components/ui/status-badge';
import type { ChangeNotice } from '@/data/schedule-changes';
import type { SubmitChangeNoticeInput } from '@/services/change-notices-types';
import type {
  RoomProposal,
  RoomProposalDecision,
  RoomProposalScope,
  RoomProposalStatus,
} from '@/services/room-proposals-types';

export const PROPOSALS_INFO_NOTE =
  'Starosta tylko proponuje. Przyjęta propozycja staje się Twoją zmianą w planie i od razu trafia do studentów.';

export function countPendingProposals(items: RoomProposal[]): number {
  return items.filter((item) => item.status === 'pending').length;
}

/** Records a lecturer decision on one pending proposal without mutating the input list. */
export function decideProposal(
  items: RoomProposal[],
  id: string,
  decision: RoomProposalDecision,
  at: Date,
  decidedBy: string | null = null,
): RoomProposal[] {
  return items.map((item) =>
    item.id === id && item.status === 'pending'
      ? { ...item, status: decision, decidedBy, decidedAt: at.toISOString() }
      : item,
  );
}

/** Splits proposals into waiting (pending) and decided groups while keeping order. */
export function splitProposalsByStatus(items: RoomProposal[]): {
  pending: RoomProposal[];
  decided: RoomProposal[];
} {
  const pending: RoomProposal[] = [];
  const decided: RoomProposal[] = [];
  for (const item of items) {
    if (item.status === 'pending') {
      pending.push(item);
    } else {
      decided.push(item);
    }
  }
  return { pending, decided };
}

/** Dynamic Polish subtitle for the lecturer's "Propozycje zmiany sali" summary card. */
export function pendingProposalsSubtitle(items: RoomProposal[]): string {
  const groups: string[] = [];
  for (const item of items) {
    if (item.status === 'pending' && !groups.includes(item.groupCode)) {
      groups.push(item.groupCode);
    }
  }

  if (groups.length === 0) {
    return 'Brak oczekujących propozycji';
  }
  if (groups.length === 1) {
    return `Od starosty ${groups[0]} · decydujesz Ty`;
  }
  if (groups.length === 2) {
    return `Od starostów ${groups[0]} i ${groups[1]} · decydujesz Ty`;
  }
  return `Od starostów ${groups.slice(0, -1).join(', ')} i ${groups[groups.length - 1]} · decydujesz Ty`;
}

export function pendingProposalsLabel(count: number): string {
  if (count === 0) {
    return 'Brak oczekujących propozycji';
  }
  if (count === 1) {
    return '1 oczekująca propozycja';
  }
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) {
    return `${count} oczekujące propozycje`;
  }
  return `${count} oczekujących propozycji`;
}

export function formatSeatsCount(seats: number): string {
  if (seats === 1) {
    return '1 miejsce';
  }
  const mod10 = seats % 10;
  const mod100 = seats % 100;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) {
    return `${seats} miejsca`;
  }
  return `${seats} miejsc`;
}

/** Formats "2.14 → 3.12 · 20 miejsc" (or "2.14 → 3.12" when seat count is unknown). */
export function formatRoomTransition(
  proposal: Pick<RoomProposal, 'currentRoom' | 'proposedRoom' | 'proposedRoomSeats'>,
): string {
  const transition = `${proposal.currentRoom} → ${proposal.proposedRoom}`;
  if (proposal.proposedRoomSeats !== null && proposal.proposedRoomSeats > 0) {
    return `${transition} · ${formatSeatsCount(proposal.proposedRoomSeats)}`;
  }
  return transition;
}

export function proposalScopeLabel(scope: RoomProposalScope): string {
  return scope === 'series' ? 'Cała seria' : 'Tylko ten termin';
}

export function proposalStatusMeta(
  status: RoomProposalStatus,
  perspective: 'lecturer' | 'starosta',
): { label: string; tone: StatusTone } {
  switch (status) {
    case 'pending':
      return {
        label: perspective === 'lecturer' ? 'Czeka na Ciebie' : 'Oczekuje',
        tone: 'warning',
      };
    case 'accepted':
      return { label: 'Przyjęta', tone: 'success' };
    case 'rejected':
      return { label: 'Odrzucona', tone: 'danger' };
  }
}

/** Converts an accepted proposal into a SCRUM-38 ChangeNotice for the in-memory student schedule. */
export function proposalToChangeNotice(proposal: RoomProposal): ChangeNotice | null {
  if (!proposal.studentClassId) {
    return null;
  }
  return {
    classId: proposal.studentClassId,
    kind: 'room',
    scope: proposal.scope,
    room: proposal.proposedRoom,
    comment: proposal.reason,
  };
}

/** Builds the SCRUM-67 SubmitChangeNoticeInput so an accepted proposal goes through the same change path. */
export function proposalToSubmitChangeInput(proposal: RoomProposal): SubmitChangeNoticeInput {
  return {
    classId: proposal.lecturerClassId ?? proposal.studentClassId ?? proposal.id,
    kind: 'room',
    scope: proposal.scope,
    room: proposal.proposedRoom,
    comment: proposal.reason,
  };
}
