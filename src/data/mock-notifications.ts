import type { UserRole } from '@/services/auth-types';
import type { AppNotification, NotificationKind } from '@/services/notifications-types';

/** One inbox entry of the prototype, placed in time relative to "now". */
interface MockEntry {
  id: string;
  kind: NotificationKind;
  title: string;
  body: string;
  source: string;
  when: (now: Date) => Date;
  read: boolean;
}

const today = (hour: number, minute: number) => (now: Date) =>
  new Date(now.getFullYear(), now.getMonth(), now.getDate(), hour, minute);

const yesterday = (hour: number, minute: number) => (now: Date) =>
  new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1, hour, minute);

/** A day of the current academic year, which starts in October. */
const academicDay = (month: number, day: number) => (now: Date) => {
  const year = now.getMonth() >= 9 ? now.getFullYear() : now.getFullYear() - 1;
  return new Date(year, month - 1, day, 9, 0);
};

const STUDENT_ENTRIES: MockEntry[] = [
  {
    id: 'n1',
    kind: 'change',
    title: 'Zmiana sali · Bazy danych LAB',
    body: 'Pn 9.11, 10:15: sala 1.05 → 2.14. Plan już zaktualizowany.',
    source: 'dr Anna Nowak · push',
    when: today(8, 2),
    read: false,
  },
  {
    id: 'n2',
    kind: 'cancellation',
    title: 'Odwołane · Systemy operacyjne WYK',
    body: 'Wt 10.11, 8:30. Zajęcia zniknęły z Twojego planu na ten dzień.',
    source: 'dr hab. Marek Wójcik · push',
    when: yesterday(16, 20),
    read: false,
  },
  {
    id: 'n5',
    kind: 'reminder',
    title: 'Bazy danych LAB o 10:15',
    body: 'Sala 2.14, dr Anna Nowak.',
    source: 'Przypomnienie z telefonu · działa offline',
    when: today(10, 0),
    read: false,
  },
  {
    id: 'n3',
    kind: 'message',
    title: 'Komunikat dla GL1',
    body: 'W czwartek kolokwium z SQL na laboratorium. Zabierzcie legitymacje.',
    source: 'Ola Mróz, starosta GL1 · push',
    when: yesterday(18, 45),
    read: true,
  },
  {
    id: 'n4',
    kind: 'group',
    title: 'Prośba o zmianę grupy odrzucona',
    body: 'Ćwiczenia C2 → C1: w C1 nie ma już miejsc. Zostajesz w C2.',
    source: 'Ola Mróz, starosta GL1',
    when: academicDay(10, 20),
    read: true,
  },
  {
    id: 'n6',
    kind: 'plan',
    title: 'Plan semestru wgrany',
    body: 'Administrator wgrał plan na semestr zimowy. Twój wybór grupy został zachowany.',
    source: 'TheGoodPlanner',
    when: academicDay(10, 1),
    read: true,
  },
];

const LECTURER_ENTRIES: MockEntry[] = [
  {
    id: 'p1',
    kind: 'roomProposal',
    title: 'Propozycja sali od starosty GL1',
    body: 'Bazy danych LAB, pn 12:15: sala 2.14 → 2.20. W 2.14 działa 10 z 16 komputerów.',
    source: 'Ola Mróz, starosta GL1 · push',
    when: today(7, 40),
    read: false,
  },
  {
    id: 'p2',
    kind: 'roomProposal',
    title: 'Propozycja sali od starosty GL7',
    body: 'Bazy danych LAB, czw 12:15: sala 2.14 → 3.12. Grupa ma kolokwium i potrzebuje większej sali.',
    source: 'Bartek Lis, starosta GL7 · push',
    when: yesterday(19, 10),
    read: false,
  },
  {
    id: 'p3',
    kind: 'changeSaved',
    title: 'Twoja zmiana jest w planie',
    body: 'Bazy danych LAB, pn 9.11: sala 1.05 → 2.14. Powiadomienie dostało 16 studentów.',
    source: 'TheGoodPlanner',
    when: today(8, 2),
    read: true,
  },
  {
    id: 'p4',
    kind: 'reminder',
    title: 'Bazy danych LAB o 10:15',
    body: 'Sala 2.14, GL1 L3, 16 osób.',
    source: 'Przypomnienie z telefonu · działa offline',
    when: today(10, 0),
    read: true,
  },
  {
    id: 'p5',
    kind: 'plan',
    title: 'Plan semestru wgrany',
    body: 'Administrator wgrał plan na semestr zimowy. Sprawdź swoje zajęcia i dodaj linki do Teams tam, gdzie są potrzebne.',
    source: 'TheGoodPlanner',
    when: academicDay(10, 1),
    read: true,
  },
];

const ENTRIES_BY_ROLE: Record<UserRole, MockEntry[]> = {
  student: STUDENT_ENTRIES,
  starosta: STUDENT_ENTRIES,
  lecturer: LECTURER_ENTRIES,
  admin: [],
};

/** Inbox entries of the prototype for a role, newest first. */
export function buildMockNotifications(role: UserRole, now: Date): AppNotification[] {
  return ENTRIES_BY_ROLE[role]
    .map(({ when, read, ...entry }) => {
      const createdAt = when(now).toISOString();
      return { ...entry, createdAt, readAt: read ? createdAt : null };
    })
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
}
