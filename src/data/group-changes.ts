import type { StatusTone } from '@/components/ui/status-badge';
import type { SegmentedOption } from '@/components/ui/segmented-control';
import { copyGroupChoice, type GroupChoice, samePlanGroups } from '@/data/groups';
import { planGroupDescription } from '@/data/plan-groups';
import { settle } from '@/hooks/use-request';
import type { AuthUser } from '@/services/auth-types';
import type {
  ChangeableKind,
  GroupChangeRequest,
  GroupChangesError,
  GroupChangesResult,
  GroupChangeStatus,
  GroupInfo,
  GroupOption,
} from '@/services/group-changes-types';

/** Longest reason a student can give for a group change. */
export const REASON_MAX_LENGTH = 200;

type PluralForms = { one: string; few: string; many: string };

/** Polish plural: 1 → one, 2–4 (not 12–14) → few, everything else → many. */
function pluralForm(n: number, forms: PluralForms): string {
  if (n === 1) {
    return forms.one;
  }
  const lastDigit = n % 10;
  const lastTwo = n % 100;
  if (lastDigit >= 2 && lastDigit <= 4 && (lastTwo < 12 || lastTwo > 14)) {
    return forms.few;
  }
  return forms.many;
}

export function peopleCount(n: number): string {
  return `${n} ${pluralForm(n, { one: 'osoba', few: 'osoby', many: 'osób' })}`;
}

/** Line on the starosta panel card, e.g. "2 prośby o zmianę grupy czekają". */
export function pendingRequestsLabel(n: number): string {
  if (n === 0) {
    return 'Brak nowych próśb o zmianę grupy';
  }
  const noun = pluralForm(n, { one: 'prośba', few: 'prośby', many: 'próśb' });
  const verb = pluralForm(n, { one: 'czeka', few: 'czekają', many: 'czeka' });
  return `${n} ${noun} o zmianę grupy ${verb}`;
}

export function groupDescription(group: GroupInfo): string {
  const people = peopleCount(group.size);
  switch (group.kind) {
    case 'dean':
      return `Wykłady i ćwiczenia · ${people}`;
    case 'language':
      return `Lektorat · ${people}`;
    default:
      return `Podgrupa ${group.parentCode ?? ''} · ${people}`;
  }
}

/** Second line of a row in "TWOJE GRUPY": for a group picked from the imported plan, its name in the plan. */
export function myGroupDescription(choice: GroupChoice, group: GroupInfo): string {
  const planned = choice.plan?.groups.find((item) => item.kind === group.kind && item.code === group.code);
  return planned ? planGroupDescription(planned) : groupDescription(group);
}

/**
 * Code in the round badge of a row, at most four characters: short codes stay as they are, long ones from the plan
 * lose the brackets, "grupa" and the cohort prefix ("C1 (GL3+GL2)" → "C1", "grupa 11 S" → "11 S", "CY_GL1" → "GL1"),
 * and names become initials ("Modelowanie Mat" → "MM").
 */
export function groupBadge(code: string): string {
  if (code.length <= 4) {
    return code;
  }
  const head = code
    .replace(/\s*\(.*\)\s*$/, '')
    .replace(/^grupa\s+/i, '')
    .replace(/^[A-Z]+_/, '');
  if (head.length <= 4) {
    return head;
  }
  const initials = head
    .split(/[\s.]+/)
    .filter((word) => word.length > 0)
    .map((word) => word[0].toUpperCase())
    .join('');
  return initials.slice(0, 4);
}

/** Note in place of the change form while requests do not cover groups picked from the imported plan. */
export const PLAN_GROUPS_CHANGE_NOTE =
  'Prośby o zmianę grup z wgranego planu jeszcze nie działają w aplikacji. Do tego czasu zmianę uzgodnij ze starostą roku.';

/** "TWOJE GRUPY" for a cohort the plan does not split into groups. */
export const WHOLE_YEAR_NOTE = 'Plan Twojego rocznika nie dzieli studentów na grupy. Widzisz zajęcia całego rocznika.';

/** "Informatyka, I st., rok 2" + "sem. zimowy" → "Informatyka I st. · rok 2 · sem. zimowy". */
export function groupScreenEyebrow(field: string | null, semester: string): string {
  if (!field) {
    return semester;
  }
  const [name, level, ...rest] = field.split(', ');
  const head = level ? `${name} ${level}` : name;
  return [head, ...rest, semester].join(' · ');
}

const KIND_NAMES: Record<ChangeableKind, string> = {
  lab: 'Laboratoria',
  exercise: 'Ćwiczenia',
};

/** Choices for "Którą grupę zmieniasz". */
export function kindOptions(choice: GroupChoice): SegmentedOption<ChangeableKind>[] {
  return [
    { value: 'lab', label: `${KIND_NAMES.lab} ${choice.lab}` },
    { value: 'exercise', label: `${KIND_NAMES.exercise} ${choice.exercise}` },
  ];
}

export function newGroupLabel(kind: ChangeableKind): string {
  return kind === 'lab' ? 'Nowa grupa laboratoryjna' : 'Nowa grupa ćwiczeniowa';
}

export function optionLabel(option: GroupOption): string {
  return option.full ? `${option.code} · pełna` : `${option.code} · ${option.size}/${option.capacity}`;
}

export function changeLabel(request: Pick<GroupChangeRequest, 'kind' | 'fromGroup' | 'toGroup'>): string {
  return `${KIND_NAMES[request.kind]} ${request.fromGroup} → ${request.toGroup}`;
}

const STATUS_LABELS: Record<GroupChangeStatus, string> = {
  pending: 'Czeka na starostę',
  accepted: 'Zatwierdzona',
  rejected: 'Odrzucona',
  cancelled: 'Anulowana',
};

const STATUS_TONES: Record<GroupChangeStatus, StatusTone> = {
  pending: 'warning',
  accepted: 'success',
  rejected: 'danger',
  cancelled: 'info',
};

export function requestStatusLabel(status: GroupChangeStatus): string {
  return STATUS_LABELS[status];
}

export function requestStatusTone(status: GroupChangeStatus): StatusTone {
  return STATUS_TONES[status];
}

const MONTHS_GENITIVE = [
  'stycznia',
  'lutego',
  'marca',
  'kwietnia',
  'maja',
  'czerwca',
  'lipca',
  'sierpnia',
  'września',
  'października',
  'listopada',
  'grudnia',
];

/** "20 października", in local time. */
export function formatRequestDate(iso: string): string {
  const date = new Date(iso);
  return `${date.getDate()} ${MONTHS_GENITIVE[date.getMonth()]}`;
}

/** Trims the reason, cuts it to the limit and turns a blank one into null. */
export function normalizeReason(raw: string): string | null {
  const trimmed = raw.trim().slice(0, REASON_MAX_LENGTH).trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function canSendRequest(form: { toGroup: string | null; sending: boolean; hasStarosta: boolean }): boolean {
  return form.toGroup !== null && !form.sending && form.hasStarosta;
}

function decidedTime(request: GroupChangeRequest): number {
  return new Date(request.decidedAt ?? request.createdAt).getTime();
}

/** The open request (shown instead of the form) and the decided ones, newest decision first. */
export function splitRequests(requests: GroupChangeRequest[]): {
  pending: GroupChangeRequest | null;
  history: GroupChangeRequest[];
} {
  const pending = requests.find((item) => item.status === 'pending') ?? null;
  const history = requests
    .filter((item) => item.status === 'accepted' || item.status === 'rejected')
    .sort((a, b) => decidedTime(b) - decidedTime(a));
  return { pending, history };
}

/** Requests the starosta has to decide: pending ones from other people. */
export function waitingForStarosta(requests: GroupChangeRequest[], starostaId: string): number {
  return requests.filter((item) => item.status === 'pending' && item.studentId !== starostaId).length;
}

export function groupsNote(starostaName: string | null): string {
  const source = 'Grupy pochodzą z planu wgranego przez administratora i z Twojego wyboru przy pierwszym logowaniu.';
  return starostaName ? `${source} Każdą zmianę zatwierdza starosta: ${starostaName}.` : source;
}

export function pendingNote(request: GroupChangeRequest): string {
  return `Do decyzji starosty zostajesz w ${request.fromGroup}, a Twój plan się nie zmienia. Dostaniesz powiadomienie o decyzji.`;
}

/** Why a send failed: a service error, or `unavailable` when the request itself threw (e.g. no network). */
export type SendFailure = GroupChangesError | 'unavailable';

export const CANCEL_ERROR_MESSAGE = 'Nie udało się anulować prośby. Spróbuj ponownie.';

/** Runs a send and returns null on success or the reason it failed, never rejecting. */
export async function sendOutcome(task: () => Promise<GroupChangesResult<GroupChangeRequest>>): Promise<SendFailure | null> {
  try {
    const result = await task();
    return result.ok ? null : result.error;
  } catch {
    return 'unavailable';
  }
}

/** Runs a cancel and resolves to whether it succeeded, never rejecting. */
export function cancelOutcome(task: () => Promise<GroupChangesResult<GroupChangeRequest>>): Promise<boolean> {
  return settle(async () => (await task()).ok);
}

export function sendErrorMessage(error: SendFailure): string {
  switch (error) {
    case 'request-pending':
      return 'Masz już prośbę, która czeka na starostę.';
    case 'invalid-target':
      return 'Wybierz inną grupę.';
    case 'no-starosta':
      return 'Twoja grupa nie ma jeszcze starosty.';
    default:
      return 'Nie udało się wysłać prośby. Spróbuj ponownie.';
  }
}

function sameChoice(a: GroupChoice | null, b: GroupChoice): boolean {
  return (
    a !== null &&
    a.field === b.field &&
    a.deanGroup === b.deanGroup &&
    a.lab === b.lab &&
    a.exercise === b.exercise &&
    samePlanGroups(a, b)
  );
}

/** The session user with the service's groups, or null when the session already has them. */
export function syncedUser(user: AuthUser, choice: GroupChoice): AuthUser | null {
  return sameChoice(user.groups, choice) ? null : { ...user, groups: copyGroupChoice(choice) };
}
