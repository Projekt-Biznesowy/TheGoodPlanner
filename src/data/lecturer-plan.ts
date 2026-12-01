import type { LecturerPlanItem } from '@/data/mock-lecturer';
import type { ScheduleDay } from '@/data/mock-schedule';
import { badgeFor, unreadLabel } from '@/data/notifications';
import { pendingProposalsLabel } from '@/data/room-proposals';
import { findClassTeamsUrl } from '@/data/schedule-changes';
import { validateTeamsLink } from '@/data/teams-link';

export interface TeamsEditorState {
  itemId: string;
  draft: string;
  error: string | null;
}

export type TeamsSubmitResult =
  | { ok: true; classId: string; url: string }
  | { ok: false; editor: TeamsEditorState };

/** Returns the saved Teams link for a lecturer plan card from the shared schedule, if linked. */
export function savedTeamsUrlFor(
  days: ScheduleDay[],
  item: Pick<LecturerPlanItem, 'studentClassId'>,
): string | undefined {
  return item.studentClassId ? findClassTeamsUrl(days, item.studentClassId) : undefined;
}

export function teamsButtonLabel(savedUrl: string | undefined): string {
  return savedUrl ? 'Link Teams dodany · zmień' : '+ Link do Teams';
}

export function canRemoveTeamsLink(savedUrl: string | undefined, classId: string | null): boolean {
  return Boolean(savedUrl && classId);
}

/** Toggles the inline Teams link editor, pre-filling any saved link when opening. */
export function toggleTeamsEditor(
  current: TeamsEditorState | null,
  itemId: string,
  savedUrl: string | undefined,
): TeamsEditorState | null {
  if (current?.itemId === itemId) {
    return null;
  }
  return { itemId, draft: savedUrl ?? '', error: null };
}

export function updateTeamsDraft(current: TeamsEditorState | null, draft: string): TeamsEditorState | null {
  if (!current) {
    return null;
  }
  return { ...current, draft, error: null };
}

/** Validates the Teams link draft and returns either a normalized payload or an editor state with a Polish error. */
export function submitTeamsEditor(editor: TeamsEditorState, classId: string | null): TeamsSubmitResult {
  const validation = validateTeamsLink(editor.draft);
  if (!validation.ok) {
    return { ok: false, editor: { ...editor, error: validation.error } };
  }
  if (!classId) {
    return { ok: false, editor: { ...editor, error: 'Nie można zapisać linku dla tych zajęć' } };
  }
  return { ok: true, classId, url: validation.url };
}

export function bellAccessibilityLabel(unreadCount: number): string {
  return `Powiadomienia, ${unreadLabel(unreadCount)}`;
}

export function proposalsCardAccessibilityLabel(pendingCount: number): string {
  return `Propozycje zmiany sali, ${pendingProposalsLabel(pendingCount)}`;
}

/** Sets the live pending count badge on the lecturer proposals tab without mutating the source list. */
export function withProposalsBadge<T extends { name: string; badge?: number }>(tabs: T[], pendingCount: number): T[] {
  const badge = badgeFor(pendingCount);
  return tabs.map((tab) => (tab.name === 'proposals' ? { ...tab, badge } : tab));
}
