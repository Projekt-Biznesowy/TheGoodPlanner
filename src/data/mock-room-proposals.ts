import type { UserRole } from '@/services/auth-types';
import type { RoomProposal } from '@/services/room-proposals-types';

type MockRoomProposalEntry = Omit<RoomProposal, 'status' | 'createdAt' | 'decidedAt'> & {
  when: (now: Date) => Date;
};

const today = (hour: number, minute: number) => (now: Date) =>
  new Date(now.getFullYear(), now.getMonth(), now.getDate(), hour, minute);

const yesterday = (hour: number, minute: number) => (now: Date) =>
  new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1, hour, minute);

/** Two waiting proposals from the lecturer prototype ("Prowadzący · Propozycje sal", Figma 6:1380). */
const LECTURER_PROPOSALS: MockRoomProposalEntry[] = [
  {
    id: 'rp-1',
    studentClassId: 'mon-2',
    classTitle: 'Bazy danych',
    classKind: 'lab',
    scheduleLabel: 'Pn 10:15–11:45',
    groupCode: 'GL1',
    proposerName: 'Ola Mróz',
    currentRoom: '2.14',
    proposedRoom: '3.12',
    reason: 'W 2.14 działa tylko 10 z 16 komputerów, a w 3.12 jest wolna pracownia.',
    when: today(7, 40),
  },
  {
    id: 'rp-2',
    studentClassId: null,
    classTitle: 'Bazy danych',
    classKind: 'lab',
    scheduleLabel: 'Pn 12:15–13:45',
    groupCode: 'GL7',
    proposerName: 'Bartek Lis',
    currentRoom: '2.14',
    proposedRoom: '1.07',
    reason: 'Grupa ma 20 osób i potrzebuje większej sali na zajęcia.',
    when: yesterday(19, 10),
  },
];

const ENTRIES_BY_ROLE: Record<UserRole, MockRoomProposalEntry[]> = {
  student: [],
  starosta: [],
  lecturer: LECTURER_PROPOSALS,
  admin: [],
};

/** Mock room proposals for a role, newest first. */
export function buildMockRoomProposals(role: UserRole, now: Date): RoomProposal[] {
  return ENTRIES_BY_ROLE[role]
    .map(({ when, ...entry }) => ({
      ...entry,
      status: 'pending' as const,
      createdAt: when(now).toISOString(),
      decidedAt: null,
    }))
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
}
