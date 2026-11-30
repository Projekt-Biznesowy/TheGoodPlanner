import { describe, expect, test } from '@jest/globals';

import {
  bellAccessibilityLabel,
  canRemoveTeamsLink,
  proposalsCardAccessibilityLabel,
  savedTeamsUrlFor,
  submitTeamsEditor,
  teamsButtonLabel,
  toggleTeamsEditor,
  updateTeamsDraft,
  withProposalsBadge,
} from '@/data/lecturer-plan';
import { LECTURER_LATER } from '@/data/mock-lecturer';
import { SCHEDULE_DAYS } from '@/data/mock-schedule';
import { setTeamsUrl } from '@/data/schedule-changes';

describe('savedTeamsUrlFor', () => {
  test('returns undefined when the lecturer item has no linked student class', () => {
    expect(savedTeamsUrlFor(SCHEDULE_DAYS, { studentClassId: null })).toBeUndefined();
  });

  test('returns undefined when the linked remote class has no saved Teams link yet', () => {
    const remoteItem = LECTURER_LATER.find((item) => item.id === 'later-hd')!;
    expect(savedTeamsUrlFor(SCHEDULE_DAYS, remoteItem)).toBeUndefined();
  });

  test('returns the saved Teams link after setTeamsUrl updates the linked class', () => {
    const url = 'https://teams.microsoft.com/l/meetup-join/19%3ameeting_hd/0';
    const updatedDays = setTeamsUrl(SCHEDULE_DAYS, 'mon-4', url);
    const remoteItem = LECTURER_LATER.find((item) => item.id === 'later-hd')!;

    expect(savedTeamsUrlFor(updatedDays, remoteItem)).toBe(url);
  });

  test('returns undefined and reverts the button label after clearing a saved link', () => {
    const savedDays = setTeamsUrl(SCHEDULE_DAYS, 'mon-4', 'https://teams.microsoft.com/l/meetup-join/19%3ameeting_hd/0');
    const clearedDays = setTeamsUrl(savedDays, 'mon-4', '');
    const remoteItem = LECTURER_LATER.find((item) => item.id === 'later-hd')!;
    const savedUrl = savedTeamsUrlFor(clearedDays, remoteItem);

    expect(savedUrl).toBeUndefined();
    expect(teamsButtonLabel(savedUrl)).toBe('+ Link do Teams');
  });
});

describe('teamsButtonLabel', () => {
  test('returns the add label when no link is saved and the edit label when saved', () => {
    expect(teamsButtonLabel(undefined)).toBe('+ Link do Teams');
    expect(teamsButtonLabel('https://teams.microsoft.com/l/meetup-join/1')).toBe('Link Teams dodany · zmień');
  });
});

describe('canRemoveTeamsLink', () => {
  test('returns false when no link is saved or the item is not linked to a class', () => {
    expect(canRemoveTeamsLink(undefined, 'mon-4')).toBe(false);
    expect(canRemoveTeamsLink('', 'mon-4')).toBe(false);
    expect(canRemoveTeamsLink('https://teams.microsoft.com/l/meetup-join/1', null)).toBe(false);
  });

  test('returns true when a link is saved on a linked class', () => {
    expect(canRemoveTeamsLink('https://teams.microsoft.com/l/meetup-join/1', 'mon-4')).toBe(true);
  });
});

describe('toggleTeamsEditor', () => {
  test('opens with an empty draft when no link is saved', () => {
    expect(toggleTeamsEditor(null, 'later-hd', undefined)).toEqual({
      itemId: 'later-hd',
      draft: '',
      error: null,
    });
  });

  test('pre-fills the saved link when opening an already saved item', () => {
    const saved = 'https://teams.microsoft.com/l/meetup-join/1';
    expect(toggleTeamsEditor(null, 'later-hd', saved)).toEqual({
      itemId: 'later-hd',
      draft: saved,
      error: null,
    });
  });

  test('closes the editor when toggling the currently open item', () => {
    expect(
      toggleTeamsEditor({ itemId: 'later-hd', draft: 'https://teams.microsoft.com/l/1', error: null }, 'later-hd', undefined),
    ).toBeNull();
  });

  test('switches to another item and clears any previous error', () => {
    const current = { itemId: 'other-item', draft: 'bad', error: 'Błąd' };
    expect(toggleTeamsEditor(current, 'later-hd', 'https://teams.microsoft.com/l/2')).toEqual({
      itemId: 'later-hd',
      draft: 'https://teams.microsoft.com/l/2',
      error: null,
    });
  });
});

describe('updateTeamsDraft', () => {
  test('updates the draft text and clears any existing error', () => {
    expect(updateTeamsDraft({ itemId: 'later-hd', draft: 'old', error: 'Błąd' }, 'new')).toEqual({
      itemId: 'later-hd',
      draft: 'new',
      error: null,
    });
  });

  test('returns null when no editor is open', () => {
    expect(updateTeamsDraft(null, 'https://teams.microsoft.com/l/1')).toBeNull();
  });
});

describe('submitTeamsEditor', () => {
  test('rejects an invalid URL with a Polish error message and keeps the editor open', () => {
    const result = submitTeamsEditor({ itemId: 'later-hd', draft: 'https://zoom.us/j/123', error: null }, 'mon-4');

    expect(result).toEqual({
      ok: false,
      editor: {
        itemId: 'later-hd',
        draft: 'https://zoom.us/j/123',
        error: 'Link musi zaczynać się od https://teams.microsoft.com/…',
      },
    });
  });

  test('rejects empty input with a Polish error message', () => {
    const result = submitTeamsEditor({ itemId: 'later-hd', draft: '   ', error: null }, 'mon-4');

    expect(result).toEqual({
      ok: false,
      editor: {
        itemId: 'later-hd',
        draft: '   ',
        error: 'Podaj link do spotkania w Teams',
      },
    });
  });

  test('rejects when the lecturer item is not linked to a student class', () => {
    const result = submitTeamsEditor(
      { itemId: 'later-gl7', draft: 'https://teams.microsoft.com/l/meetup-join/1', error: null },
      null,
    );

    expect(result).toEqual({
      ok: false,
      editor: {
        itemId: 'later-gl7',
        draft: 'https://teams.microsoft.com/l/meetup-join/1',
        error: 'Nie można zapisać linku dla tych zajęć',
      },
    });
  });

  test('normalizes and accepts a valid Teams link', () => {
    const result = submitTeamsEditor(
      { itemId: 'later-hd', draft: '  HTTPS://Teams.Microsoft.com/l/meetup-join/1  ', error: null },
      'mon-4',
    );

    expect(result).toEqual({
      ok: true,
      classId: 'mon-4',
      url: 'https://teams.microsoft.com/l/meetup-join/1',
    });
  });
});

describe('accessibility labels', () => {
  test('formats the header bell accessibility label from unread count', () => {
    expect(bellAccessibilityLabel(2)).toBe('Powiadomienia, 2 nieprzeczytane');
    expect(bellAccessibilityLabel(0)).toBe('Powiadomienia, Wszystko przeczytane');
  });

  test('formats the proposals card accessibility label from pending count', () => {
    expect(proposalsCardAccessibilityLabel(2)).toBe('Propozycje zmiany sali, 2 oczekujące propozycje');
    expect(proposalsCardAccessibilityLabel(1)).toBe('Propozycje zmiany sali, 1 oczekująca propozycja');
    expect(proposalsCardAccessibilityLabel(0)).toBe('Propozycje zmiany sali, Brak oczekujących propozycji');
  });
});

describe('withProposalsBadge', () => {
  test('attaches pending count badge to the proposals tab and hides it at zero without mutating input', () => {
    const tabs: { name: string; title: string; badge?: number }[] = [
      { name: 'index', title: 'Plan' },
      { name: 'proposals', title: 'Propozycje' },
      { name: 'settings', title: 'Ustawienia' },
    ];

    expect(withProposalsBadge(tabs, 2)).toEqual([
      { name: 'index', title: 'Plan' },
      { name: 'proposals', title: 'Propozycje', badge: 2 },
      { name: 'settings', title: 'Ustawienia' },
    ]);
    expect(withProposalsBadge(tabs, 1)[1].badge).toBe(1);
    expect(withProposalsBadge(tabs, 0)[1].badge).toBeUndefined();
    expect(tabs[1]).toEqual({ name: 'proposals', title: 'Propozycje' });
  });
});
