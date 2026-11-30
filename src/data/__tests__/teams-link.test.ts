import { describe, expect, test } from '@jest/globals';

import { validateTeamsLink } from '@/data/teams-link';

describe('validateTeamsLink', () => {
  test('accepts a standard meetup-join link with query parameters', () => {
    const url = 'https://teams.microsoft.com/l/meetup-join/19%3ameeting_abc%40thread.v2/0?context=%7b%22Tid%22%3a%22123%22%7d';
    expect(validateTeamsLink(url)).toEqual({ ok: true, url });
  });

  test('accepts a /meet/ Teams link', () => {
    const url = 'https://teams.microsoft.com/meet/314159265?p=abcXYZ';
    expect(validateTeamsLink(url)).toEqual({ ok: true, url });
  });

  test('trims outer whitespace and normalizes scheme and host while preserving path case', () => {
    expect(validateTeamsLink('  HTTPS://Teams.Microsoft.com/l/Meetup-Join/AbC?X=1  ')).toEqual({
      ok: true,
      url: 'https://teams.microsoft.com/l/Meetup-Join/AbC?X=1',
    });
  });

  test('rejects empty and whitespace-only input with a Polish error message', () => {
    expect(validateTeamsLink('')).toEqual({
      ok: false,
      error: 'Podaj link do spotkania w Teams',
    });
    expect(validateTeamsLink('   \t\n ')).toEqual({
      ok: false,
      error: 'Podaj link do spotkania w Teams',
    });
  });

  test('rejects non-HTTPS schemes and missing schemes', () => {
    const expected = {
      ok: false,
      error: 'Link musi zaczynać się od https://teams.microsoft.com/…',
    };
    expect(validateTeamsLink('http://teams.microsoft.com/l/meetup-join/1')).toEqual(expected);
    expect(validateTeamsLink('javascript:alert(1)')).toEqual(expected);
    expect(validateTeamsLink('teams.microsoft.com/l/meetup-join/1')).toEqual(expected);
  });

  test('rejects other providers, subdomains, look-alike hosts, userinfo, ports, and backslashes', () => {
    const expected = {
      ok: false,
      error: 'Link musi zaczynać się od https://teams.microsoft.com/…',
    };
    expect(validateTeamsLink('https://zoom.us/j/123456')).toEqual(expected);
    expect(validateTeamsLink('https://meet.google.com/abc-defg-hij')).toEqual(expected);
    expect(validateTeamsLink('https://teams.microsoft.com.evil.com/l/meetup-join/1')).toEqual(expected);
    expect(validateTeamsLink('https://evil-teams.microsoft.com/l/meetup-join/1')).toEqual(expected);
    expect(validateTeamsLink('https://sub.teams.microsoft.com/l/meetup-join/1')).toEqual(expected);
    expect(validateTeamsLink('https://teams.microsoft.com@evil.com/l/meetup-join/1')).toEqual(expected);
    expect(validateTeamsLink('https://user@teams.microsoft.com/l/meetup-join/1')).toEqual(expected);
    expect(validateTeamsLink('https://teams.microsoft.com:8443/l/meetup-join/1')).toEqual(expected);
    expect(validateTeamsLink('https://teams.microsoft.com\\@evil.com/x')).toEqual(expected);
  });

  test('rejects internal whitespace in the URL', () => {
    expect(validateTeamsLink('https://teams.microsoft.com/l/meetup join/1')).toEqual({
      ok: false,
      error: 'Link do spotkania w Teams nie może zawierać spacji',
    });
  });

  test('rejects bare root URLs without a meeting path', () => {
    const expected = {
      ok: false,
      error: 'Wklej pełny link do spotkania w Teams',
    };
    expect(validateTeamsLink('https://teams.microsoft.com')).toEqual(expected);
    expect(validateTeamsLink('https://teams.microsoft.com/')).toEqual(expected);
    expect(validateTeamsLink('https://teams.microsoft.com///')).toEqual(expected);
    expect(validateTeamsLink('https://teams.microsoft.com/?foo=bar')).toEqual(expected);
    expect(validateTeamsLink('https://teams.microsoft.com/#top')).toEqual(expected);
  });
});
