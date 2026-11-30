export const TEAMS_URL_PREFIX = 'https://teams.microsoft.com/';

export type TeamsLinkValidationResult = { ok: true; url: string } | { ok: false; error: string };

const TEAMS_URL_PATTERN = /^https:\/\/teams\.microsoft\.com(\/.*)?$/i;

/** Validates and normalizes a Microsoft Teams meeting URL for remote classes. */
export function validateTeamsLink(raw: string): TeamsLinkValidationResult {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: false, error: 'Podaj link do spotkania w Teams' };
  }
  if (/\s/.test(trimmed)) {
    return { ok: false, error: 'Link do spotkania w Teams nie może zawierać spacji' };
  }
  if (trimmed.includes('\\')) {
    return { ok: false, error: 'Link musi zaczynać się od https://teams.microsoft.com/…' };
  }

  const match = TEAMS_URL_PATTERN.exec(trimmed);
  if (!match) {
    return { ok: false, error: 'Link musi zaczynać się od https://teams.microsoft.com/…' };
  }

  const rest = match[1] ?? '';
  const pathname = rest.split(/[?#]/, 1)[0];
  if (pathname.replace(/^\/+/, '').length === 0) {
    return { ok: false, error: 'Wklej pełny link do spotkania w Teams' };
  }

  return { ok: true, url: `${TEAMS_URL_PREFIX}${rest.slice(1)}` };
}
