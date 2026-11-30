import type { RoomProposal, RoomProposalDecision } from '@/services/room-proposals-types';

export function countPendingProposals(items: RoomProposal[]): number {
  return items.filter((item) => item.status === 'pending').length;
}

/** Records a lecturer decision on one pending proposal without mutating the input list. */
export function decideProposal(
  items: RoomProposal[],
  id: string,
  decision: RoomProposalDecision,
  at: Date,
): RoomProposal[] {
  return items.map((item) =>
    item.id === id && item.status === 'pending'
      ? { ...item, status: decision, decidedAt: at.toISOString() }
      : item,
  );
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
