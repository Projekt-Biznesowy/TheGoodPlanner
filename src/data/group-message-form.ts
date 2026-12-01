import type { GroupMessageRecipient, GroupMessageSendError, GroupMessagesUser } from '@/services/group-messages-types';

export type GroupMessageVariant = 'lecturer' | 'starosta';

export const GROUP_MESSAGE_COPY = {
  offlineTitle: 'Jesteś offline',
  offlineMessage: 'Bez internetu nie wyślesz komunikatu do grupy. Wpisana treść zostanie zachowana.',
  offlineButtonLabel: 'Wyślesz po połączeniu z internetem',
  errorTitle: 'Nie udało się wysłać komunikatu',
  errorDescription: 'Serwer nie odpowiedział. Nikt nie dostał powiadomienia. Treść została zachowana, spróbuj ponownie.',
  errorNotAllowedDescription: 'Nie możesz wysłać komunikatu do wybranych odbiorców.',
  errorInvalidInputDescription: 'Wybierz co najmniej jedną grupę i wpisz treść komunikatu.',
  retryLabel: 'Spróbuj ponownie',
  sendingLabel: 'Wysyłanie…',
  emptySendLabel: 'Wyślij komunikat',
  bodyPlaceholder: 'Np. Zaczynamy o 10:30 zamiast 10:15. Sala bez zmian.',
  lecturerNote:
    'Komunikat nie zmienia planu zajęć. Jeśli zmienia się sala, godzina lub zajęcia są odwołane, użyj formularza „Zgłoś zmianę”.',
  lecturerChangeLinkLabel: 'Zgłoś zmianę',
  starostaNote:
    'Starosta może pisać tylko do swojej grupy i jej podgrup. Komunikat nie zmienia planu zajęć.',
  sentTitle: 'Komunikat wysłany',
  sentNote: 'Odbiorcy dostaną powiadomienie z etykietą KOMUNIKAT w swojej skrzynce.',
} as const;

export function formatRecipientsHeaderCount(count: number): string {
  if (count === 1) {
    return '1 osoba';
  }
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) {
    return `${count} osoby`;
  }
  return `${count} osób`;
}

export function formatGenitivePeopleCount(count: number): string {
  if (count === 1) {
    return '1 osoby';
  }
  return `${count} osób`;
}

export function formatSentSummary(count: number): string {
  return `Wysłano do ${formatGenitivePeopleCount(count)}.`;
}

export function formatSendButtonLabel(count: number): string {
  if (count <= 0) {
    return GROUP_MESSAGE_COPY.emptySendLabel;
  }
  return `Wyślij do ${formatGenitivePeopleCount(count)}`;
}

export function toggleRecipient(selectedIds: string[], id: string): string[] {
  return selectedIds.includes(id)
    ? selectedIds.filter((item) => item !== id)
    : [...selectedIds, id];
}

/** Counts recipients, deduplicating child subgroups when their whole dean group is also selected. */
export function countRecipientsList(selected: GroupMessageRecipient[]): number {
  const wholeGroups = new Set(
    selected
      .filter((r) => r.parentGroupCode === null && r.id === `group-${r.groupCode}`)
      .map((r) => r.groupCode),
  );

  return selected.reduce((sum, recipient) => {
    if (recipient.parentGroupCode && wholeGroups.has(recipient.parentGroupCode)) {
      return sum;
    }
    return sum + recipient.memberCount;
  }, 0);
}

/** Counts selected people by recipient id, deduplicating child subgroups when whole dean group is selected. */
export function countSelectedPeople(
  recipients: GroupMessageRecipient[],
  selectedIds: string[],
): number {
  const selectedSet = new Set(selectedIds);
  const selectedList = recipients.filter((r) => selectedSet.has(r.id));
  return countRecipientsList(selectedList);
}

export function senderIdentityLabel(
  user: Pick<GroupMessagesUser, 'name' | 'groups'> | null,
  variant: GroupMessageVariant,
): string {
  const name = user?.name?.trim() || (variant === 'lecturer' ? 'Prowadzący' : 'Starosta');
  if (variant === 'starosta') {
    const groupCode = user?.groups?.deanGroup ?? 'GL1';
    return `jako ${name} · starosta ${groupCode}`;
  }
  return `jako ${name}`;
}

export function sendMessageErrorDescription(error?: GroupMessageSendError | null): string {
  switch (error) {
    case 'not-allowed':
      return GROUP_MESSAGE_COPY.errorNotAllowedDescription;
    case 'invalid-input':
      return GROUP_MESSAGE_COPY.errorInvalidInputDescription;
    case 'unavailable':
    case null:
    case undefined:
      return GROUP_MESSAGE_COPY.errorDescription;
  }
}

export interface GroupMessageFormStateInput {
  recipients: GroupMessageRecipient[];
  selectedIds: string[];
  body: string;
  isOffline: boolean;
  sending: boolean;
  submitError?: GroupMessageSendError | null;
}

export interface GroupMessageFormViewState {
  recipientCount: number;
  headerCountLabel: string;
  banner: 'offline' | 'error' | 'none';
  buttonLabel: string;
  buttonDisabled: boolean;
  buttonLoading: boolean;
  canSubmit: boolean;
  errorRetrying: boolean;
}

export function resolveGroupMessageFormState({
  recipients,
  selectedIds,
  body,
  isOffline,
  sending,
  submitError = null,
}: GroupMessageFormStateInput): GroupMessageFormViewState {
  const recipientCount = countSelectedPeople(recipients, selectedIds);
  const headerCountLabel = formatRecipientsHeaderCount(recipientCount);
  const hasContent = body.trim().length > 0 && recipientCount > 0;

  if (isOffline) {
    return {
      recipientCount,
      headerCountLabel,
      banner: 'offline',
      buttonLabel: GROUP_MESSAGE_COPY.offlineButtonLabel,
      buttonDisabled: true,
      buttonLoading: false,
      canSubmit: false,
      errorRetrying: false,
    };
  }

  const banner = submitError ? 'error' : 'none';

  return {
    recipientCount,
    headerCountLabel,
    banner,
    buttonLabel: sending ? GROUP_MESSAGE_COPY.sendingLabel : formatSendButtonLabel(recipientCount),
    buttonDisabled: !hasContent,
    buttonLoading: sending,
    canSubmit: hasContent && !sending,
    errorRetrying: banner === 'error' && sending,
  };
}
