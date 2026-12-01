import { formatRequestDate, waitingForStarosta } from '@/data/group-changes';
import type {
  GroupChangeRequest,
  GroupChangesError,
  GroupMember,
  MyGroups,
} from '@/services/group-changes-types';

/** Labels and counts of the starosta panel (StarostaGrupa.dc.html, SCRUM-72). */

export type SubgroupSeats = Record<string, { size: number; capacity: number | null }>;

/** A refusal from the service, or a request that never reached it. */
export type PanelFailure = GroupChangesError | 'network';

function sameLocalDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

/** "dziś, 9:40", "wczoraj" or "20 października", in local time. */
export function requestTimeLabel(iso: string, now: Date): string {
  const date = new Date(iso);
  if (sameLocalDay(date, now)) {
    return `dziś, ${date.getHours()}:${String(date.getMinutes()).padStart(2, '0')}`;
  }
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  return sameLocalDay(date, yesterday) ? 'wczoraj' : formatRequestDate(iso);
}

/** Seats of every lab and exercise subgroup of the starosta's dean group (own groups and the other options). */
export function subgroupSeats(data: MyGroups): SubgroupSeats {
  const seats: SubgroupSeats = {};
  for (const group of data.groups) {
    if (group.kind === 'lab' || group.kind === 'exercise') {
      seats[group.code] = { size: group.size, capacity: group.capacity };
    }
  }
  for (const option of [...data.options.lab, ...data.options.exercise]) {
    seats[option.code] = { size: option.size, capacity: option.capacity };
  }
  return seats;
}

function isFull(seat: { size: number; capacity: number | null }): boolean {
  return seat.capacity !== null && seat.size >= seat.capacity;
}

/** "L4: 15 z 16 miejsc zajętych", red on the card when the target is full. */
export function occupancyLine(request: Pick<GroupChangeRequest, 'toGroup'>, seats: SubgroupSeats): { text: string; full: boolean } {
  const seat = seats[request.toGroup];
  if (!seat || seat.capacity === null) {
    return { text: '', full: false };
  }
  return { text: `${request.toGroup}: ${seat.size} z ${seat.capacity} miejsc zajętych`, full: isFull(seat) };
}

export function reasonText(reason: string | null): string {
  return reason ? `„${reason}”` : 'Bez podanego powodu.';
}

export function decisionLabel(status: 'accepted' | 'rejected'): string {
  return status === 'accepted' ? 'Zatwierdzona · student ma nowy plan' : 'Odrzucona · student dostał informację';
}

export function decisionErrorMessage(error: PanelFailure, toGroup: string): string {
  switch (error) {
    case 'group-full':
      return `Brak miejsc w ${toGroup}. Przenieś kogoś z ${toGroup} albo odrzuć prośbę.`;
    case 'own-request':
      return 'Nie możesz rozpatrzyć własnej prośby.';
    case 'not-pending':
      return 'Ta prośba jest już rozpatrzona.';
    case 'invalid-target':
      return 'Student zmienił już grupę, prośba jest nieaktualna.';
    case 'not-allowed':
      return 'Ta prośba nie dotyczy Twojej grupy.';
    default:
      return 'Nie udało się zapisać decyzji. Spróbuj ponownie.';
  }
}

export function moveErrorMessage(error: PanelFailure, toGroup: string): string {
  switch (error) {
    case 'group-full':
      return `Brak miejsc w ${toGroup}.`;
    case 'own-request':
      return 'Nie możesz przenieść siebie.';
    case 'invalid-target':
      return 'Ta osoba jest już w innej podgrupie.';
    case 'not-allowed':
      return 'Ta osoba nie należy do Twojej grupy.';
    default:
      return 'Nie udało się przenieść studenta. Spróbuj ponownie.';
  }
}

export function isOwnRequest(request: GroupChangeRequest, starostaId: string): boolean {
  return request.studentId === starostaId;
}

/** Pending requests and those decided during this visit, in the service's order (newest first). */
export function shownRequests(requests: GroupChangeRequest[], decidedIds: readonly string[]): GroupChangeRequest[] {
  return requests.filter((request) => request.status === 'pending' || decidedIds.includes(request.id));
}

/** Requests waiting for the starosta's decision; their own request is not counted, as on the Grupa tab. */
export function pendingCount(requests: GroupChangeRequest[], starostaId: string): number {
  return waitingForStarosta(requests, starostaId);
}

export function labMembers(members: GroupMember[], code: string): GroupMember[] {
  return members.filter((member) => member.choice.lab === code).sort((a, b) => a.name.localeCompare(b.name, 'pl'));
}

/** Subgroups a student can be moved to, the full ones marked. */
export function moveTargets(codes: string[], current: string, seats: SubgroupSeats): { code: string; full: boolean }[] {
  return codes
    .filter((code) => code !== current)
    .map((code) => ({ code, full: seats[code] ? isFull(seats[code]) : false }));
}

/** Messages after an action: a success clears them all (a freed seat makes old ones wrong), a refusal sets one. */
export function nextErrors(errors: Record<string, string>, id: string, message: string | null): Record<string, string> {
  return message === null ? {} : { ...errors, [id]: message };
}

/** A refusal means the data on screen is out of date, so it is read again; a lost connection is not. */
export function reloadsAfter(failure: PanelFailure): boolean {
  return failure !== 'network';
}

/** A request decided elsewhere stays on screen with its status and message instead of vanishing. */
export function keepsCardAfter(failure: PanelFailure): boolean {
  return failure === 'not-pending';
}

/** The lab subgroup on screen: the pick while it belongs to the group, else the starosta's own lab, else the first. */
export function shownLab(picked: string | null, codes: string[], ownLab: string | undefined): string {
  if (picked && codes.includes(picked)) {
    return picked;
  }
  if (ownLab && codes.includes(ownLab)) {
    return ownLab;
  }
  return codes[0] ?? '';
}
