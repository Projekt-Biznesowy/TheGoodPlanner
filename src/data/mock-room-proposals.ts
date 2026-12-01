import type { UserRole } from '@/services/auth-types';
import type { RoomProposal } from '@/services/room-proposals-types';

type MockRoomProposalEntry = Omit<RoomProposal, 'status' | 'createdAt' | 'decidedAt' | 'decidedBy'> & {
  when: (now: Date) => Date;
};

const today = (hour: number, minute: number) => (now: Date) =>
  new Date(now.getFullYear(), now.getMonth(), now.getDate(), hour, minute);

const yesterday = (hour: number, minute: number) => (now: Date) =>
  new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1, hour, minute);

/** Two waiting proposals from the lecturer prototype ("Prowadzący · Propozycje sal", Figma 6:1380). */
const INITIAL_PROPOSALS: MockRoomProposalEntry[] = [
  {
    id: 'rp-1',
    studentClassId: 'mon-2',
    lecturerClassId: 'lect-gl1-l3',
    scope: 'occurrence',
    classOccurrenceId: 'occ-mon-2',
    classSeriesId: null,
    classTitle: 'Bazy danych',
    classKind: 'lab',
    scheduleLabel: 'Pn 10:15–11:45',
    dateLabel: 'Poniedziałek 9.11 · 10:15–11:45',
    groupCode: 'GL1',
    proposedBy: 'u-4',
    proposerName: 'Ola Mróz',
    currentRoom: '2.14',
    proposedRoom: '3.12',
    proposedRoomSeats: 20,
    reason: 'W 2.14 działa tylko 10 z 16 komputerów, a w 3.12 jest wolna pracownia.',
    when: today(7, 40),
  },
  {
    id: 'rp-2',
    studentClassId: null,
    lecturerClassId: 'lect-gl7',
    scope: 'occurrence',
    classOccurrenceId: 'occ-mon-gl7',
    classSeriesId: null,
    classTitle: 'Bazy danych',
    classKind: 'lab',
    scheduleLabel: 'Pn 12:15–13:45',
    dateLabel: 'Poniedziałek 9.11 · 12:15–13:45',
    groupCode: 'GL7',
    proposedBy: 'u-starosta-gl7',
    proposerName: 'Bartek Lis',
    currentRoom: '2.14',
    proposedRoom: '1.07',
    proposedRoomSeats: 28,
    reason: 'Grupa ma 20 osób i potrzebuje większej sali na zajęcia.',
    when: yesterday(19, 10),
  },
];

/** Initial shared room proposals for the mock store, newest first. */
export function buildInitialMockRoomProposals(now: Date): RoomProposal[] {
  return INITIAL_PROPOSALS.map(({ when, ...entry }) => ({
    ...entry,
    status: 'pending' as const,
    createdAt: when(now).toISOString(),
    decidedBy: null,
    decidedAt: null,
  })).sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
}

/** Mock room proposals visible to a role at start, newest first. */
export function buildMockRoomProposals(role: UserRole, now: Date): RoomProposal[] {
  const all = buildInitialMockRoomProposals(now);
  switch (role) {
    case 'lecturer':
      return all;
    case 'starosta':
      return all.filter((item) => item.groupCode === 'GL1');
    case 'student':
    case 'admin':
      return [];
  }
}
