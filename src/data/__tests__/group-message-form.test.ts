import { describe, expect, test } from '@jest/globals';

import {
  countRecipientsList,
  countSelectedPeople,
  formatGenitivePeopleCount,
  formatRecipientsHeaderCount,
  formatSendButtonLabel,
  formatSentSummary,
  GROUP_MESSAGE_COPY,
  resolveGroupMessageFormState,
  senderIdentityLabel,
  sendMessageErrorDescription,
  toggleRecipient,
} from '@/data/group-message-form';
import type { GroupMessageRecipient } from '@/services/group-messages-types';

const starostaRecipients: GroupMessageRecipient[] = [
  { id: 'group-GL1', label: 'Cała GL1', groupCode: 'GL1', parentGroupCode: null, memberCount: 62, classSeriesId: null },
  { id: 'subgroup-L1', label: 'L1', groupCode: 'L1', parentGroupCode: 'GL1', memberCount: 16, classSeriesId: null },
  { id: 'subgroup-L3', label: 'L3', groupCode: 'L3', parentGroupCode: 'GL1', memberCount: 16, classSeriesId: null },
  { id: 'subgroup-C1', label: 'C1', groupCode: 'C1', parentGroupCode: 'GL1', memberCount: 31, classSeriesId: null },
];

const lecturerRecipients: GroupMessageRecipient[] = [
  { id: 'lect-gl1-l3', label: 'Bazy danych LAB · GL1 L3', groupCode: 'L3', parentGroupCode: null, memberCount: 16, classSeriesId: 'lect-gl1-l3' },
  { id: 'lect-gl7', label: 'Bazy danych LAB · GL7', groupCode: 'GL7', parentGroupCode: null, memberCount: 20, classSeriesId: 'lect-gl7' },
];

describe('recipient counting and Polish formatting', () => {
  test('formats header count using Polish plural rules', () => {
    expect(formatRecipientsHeaderCount(0)).toBe('0 osób');
    expect(formatRecipientsHeaderCount(1)).toBe('1 osoba');
    expect(formatRecipientsHeaderCount(2)).toBe('2 osoby');
    expect(formatRecipientsHeaderCount(4)).toBe('4 osoby');
    expect(formatRecipientsHeaderCount(5)).toBe('5 osób');
    expect(formatRecipientsHeaderCount(16)).toBe('16 osób');
    expect(formatRecipientsHeaderCount(22)).toBe('22 osoby');
  });

  test('formats send button label and genitive summary for zero, one, and multiple recipients', () => {
    expect(formatGenitivePeopleCount(1)).toBe('1 osoby');
    expect(formatGenitivePeopleCount(2)).toBe('2 osób');
    expect(formatGenitivePeopleCount(4)).toBe('4 osób');
    expect(formatGenitivePeopleCount(16)).toBe('16 osób');
    expect(formatSentSummary(1)).toBe('Wysłano do 1 osoby.');
    expect(formatSentSummary(2)).toBe('Wysłano do 2 osób.');
    expect(formatSentSummary(22)).toBe('Wysłano do 22 osób.');
    expect(formatSendButtonLabel(0)).toBe('Wyślij komunikat');
    expect(formatSendButtonLabel(1)).toBe('Wyślij do 1 osoby');
    expect(formatSendButtonLabel(16)).toBe('Wyślij do 16 osób');
    expect(formatSendButtonLabel(36)).toBe('Wyślij do 36 osób');
  });

  test('sums selected recipients and deduplicates subgroups when whole dean group is selected', () => {
    expect(countRecipientsList(lecturerRecipients)).toBe(36);
    expect(countSelectedPeople(lecturerRecipients, ['lect-gl1-l3', 'lect-gl7'])).toBe(36);
    expect(countSelectedPeople(starostaRecipients, ['subgroup-L1', 'subgroup-L3'])).toBe(32);
    expect(countSelectedPeople(starostaRecipients, ['group-GL1', 'subgroup-L3'])).toBe(62);
  });

  test('toggles recipient ids without mutating input array', () => {
    const initial = ['lect-gl1-l3'];
    const added = toggleRecipient(initial, 'lect-gl7');
    expect(added).toEqual(['lect-gl1-l3', 'lect-gl7']);
    expect(initial).toEqual(['lect-gl1-l3']);
    expect(toggleRecipient(added, 'lect-gl1-l3')).toEqual(['lect-gl7']);
  });
});

describe('senderIdentityLabel', () => {
  test('formats lecturer and starosta sender lines', () => {
    expect(senderIdentityLabel({ name: 'dr Anna Nowak', groups: null }, 'lecturer')).toBe('jako dr Anna Nowak');
    expect(
      senderIdentityLabel(
        { name: 'Ola Mróz', groups: { field: 'Informatyka', deanGroup: 'GL1', lab: 'L3', exercise: 'C2' } },
        'starosta',
      ),
    ).toBe('jako Ola Mróz · starosta GL1');
  });
});

describe('resolveGroupMessageFormState', () => {
  test('blocks sending when body is empty or whitespace or no recipient is selected', () => {
    const emptyBody = resolveGroupMessageFormState({
      recipients: lecturerRecipients,
      selectedIds: ['lect-gl1-l3'],
      body: '   ',
      isOffline: false,
      sending: false,
    });
    expect(emptyBody.canSubmit).toBe(false);
    expect(emptyBody.buttonDisabled).toBe(true);
    expect(emptyBody.buttonLabel).toBe('Wyślij do 16 osób');

    const noRecipient = resolveGroupMessageFormState({
      recipients: lecturerRecipients,
      selectedIds: [],
      body: 'Zaczynamy 10 minut później.',
      isOffline: false,
      sending: false,
    });
    expect(noRecipient.canSubmit).toBe(false);
    expect(noRecipient.buttonDisabled).toBe(true);
    expect(noRecipient.buttonLabel).toBe('Wyślij komunikat');
  });

  test('allows sending when body and recipients are valid', () => {
    const ready = resolveGroupMessageFormState({
      recipients: lecturerRecipients,
      selectedIds: ['lect-gl1-l3', 'lect-gl7'],
      body: 'Spóźnię się 10 minut.',
      isOffline: false,
      sending: false,
    });
    expect(ready.canSubmit).toBe(true);
    expect(ready.buttonDisabled).toBe(false);
    expect(ready.buttonLabel).toBe('Wyślij do 36 osób');
    expect(ready.headerCountLabel).toBe('36 osób');
  });

  test('offline takes precedence over error and disables sending', () => {
    const state = resolveGroupMessageFormState({
      recipients: lecturerRecipients,
      selectedIds: ['lect-gl1-l3'],
      body: 'Tekst',
      isOffline: true,
      sending: false,
      submitError: 'unavailable',
    });
    expect(state.banner).toBe('offline');
    expect(state.buttonDisabled).toBe(true);
    expect(state.canSubmit).toBe(false);
    expect(state.buttonLabel).toBe(GROUP_MESSAGE_COPY.offlineButtonLabel);
  });

  test('shows sending state and error retry state while keeping button enabled', () => {
    const sendingState = resolveGroupMessageFormState({
      recipients: lecturerRecipients,
      selectedIds: ['lect-gl1-l3'],
      body: 'Tekst',
      isOffline: false,
      sending: true,
      submitError: 'unavailable',
    });
    expect(sendingState.banner).toBe('error');
    expect(sendingState.buttonLabel).toBe('Wysyłanie…');
    expect(sendingState.buttonLoading).toBe(true);
    expect(sendingState.errorRetrying).toBe(true);
    expect(sendingState.canSubmit).toBe(false);
    expect(sendMessageErrorDescription('unavailable')).toBe(GROUP_MESSAGE_COPY.errorDescription);
  });
});
