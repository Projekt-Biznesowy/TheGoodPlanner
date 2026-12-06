import { type FieldFilters, sameFilters } from '@/data/field-plan';
import type { ClassKind } from '@/data/mock-schedule';
import type { FieldClass } from '@/services/field-plan-types';

/** A plan tab saved from the browser: a search over the whole field shown next to "Główny" and "Tylko laby". */
export interface SavedTab {
  id: string;
  label: string;
  filters: FieldFilters;
  /** "Dodawaj nowe zajęcia z filtra"; takes effect once the backend sends new classes of the field. */
  autoAdd: boolean;
}

/** What one user built on top of the official plan; kept on the device. */
export interface UserPlanPersonalization {
  /** Copies of classes added from the browser, so the plan shows them without the network. */
  addedClasses: FieldClass[];
  tabs: SavedTab[];
  /** Classes (whole series) the user hid from their plan with "Ukryj u mnie" (SCRUM-60). */
  hiddenClassIds?: string[];
}

export type PersonalizationStore = Record<string, UserPlanPersonalization>;

export const EMPTY_PERSONALIZATION: UserPlanPersonalization = { addedClasses: [], tabs: [] };

export const PERSONALIZATION_STORAGE_KEY = 'thegoodplanner.plan-personalization.v1';

const KINDS: readonly ClassKind[] = ['lecture', 'exercise', 'lab', 'project', 'language'];

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const optionalString = (value: unknown): string | null | undefined =>
  value === null ? null : typeof value === 'string' ? value : undefined;

function parseFilters(value: unknown): FieldFilters | null {
  if (!isRecord(value)) {
    return null;
  }
  const group = optionalString(value.group);
  const lecturer = optionalString(value.lecturer);
  const room = optionalString(value.room);
  const kind = value.kind === null ? null : KINDS.find((candidate) => candidate === value.kind);
  if (group === undefined || lecturer === undefined || room === undefined || kind === undefined) {
    return null;
  }
  return { group, lecturer, room, kind };
}

function parseTab(value: unknown): SavedTab | null {
  if (!isRecord(value) || typeof value.id !== 'string' || typeof value.label !== 'string') {
    return null;
  }
  const filters = parseFilters(value.filters);
  if (!filters) {
    return null;
  }
  return { id: value.id, label: value.label, filters, autoAdd: value.autoAdd === true };
}

const STRING_FIELDS = ['id', 'dayId', 'startTime', 'endTime', 'title', 'room', 'roomCode', 'lecturer', 'groupLabel'] as const;

function parseFieldClass(value: unknown): FieldClass | null {
  if (!isRecord(value) || STRING_FIELDS.some((key) => typeof value[key] !== 'string')) {
    return null;
  }
  const kind = KINDS.find((candidate) => candidate === value.kind);
  const deanGroups = Array.isArray(value.deanGroups) ? value.deanGroups : null;
  if (!kind || !deanGroups || deanGroups.some((group) => typeof group !== 'string')) {
    return null;
  }
  return {
    id: value.id as string,
    dayId: value.dayId as string,
    startTime: value.startTime as string,
    endTime: value.endTime as string,
    kind,
    title: value.title as string,
    room: value.room as string,
    roomCode: value.roomCode as string,
    lecturer: value.lecturer as string,
    groupLabel: value.groupLabel as string,
    deanGroups: deanGroups as string[],
    mine: false,
  };
}

function parseUser(value: unknown): UserPlanPersonalization {
  if (!isRecord(value)) {
    return EMPTY_PERSONALIZATION;
  }
  const addedClasses = Array.isArray(value.addedClasses)
    ? value.addedClasses.map(parseFieldClass).filter((item): item is FieldClass => item !== null)
    : [];
  const tabs = Array.isArray(value.tabs) ? value.tabs.map(parseTab).filter((tab): tab is SavedTab => tab !== null) : [];
  const hiddenClassIds = Array.isArray(value.hiddenClassIds)
    ? value.hiddenClassIds.filter((id): id is string => typeof id === 'string')
    : [];
  if (addedClasses.length === 0 && tabs.length === 0 && hiddenClassIds.length === 0) {
    return EMPTY_PERSONALIZATION;
  }
  return hiddenClassIds.length > 0 ? { addedClasses, tabs, hiddenClassIds } : { addedClasses, tabs };
}

/** Reads the saved store; anything missing, broken or from an older shape starts empty. */
export function parsePersonalizationStore(raw: string | null): PersonalizationStore {
  if (!raw) {
    return {};
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed)) {
      return {};
    }
    return Object.fromEntries(Object.entries(parsed).map(([userId, value]) => [userId, parseUser(value)]));
  } catch {
    return {};
  }
}

export function serializePersonalizationStore(store: PersonalizationStore): string {
  return JSON.stringify(store);
}

/**
 * Store key of a user. Joins the id and the e-mail: the auth mock hands out `u-5`, `u-6`… again after a reload,
 * so the id alone could show one person's tabs to someone who signs up later.
 */
export function personalizationKey(user: { id: string; email: string }): string {
  return `${user.id}|${user.email}`;
}

export function userData(store: PersonalizationStore, key: string): UserPlanPersonalization {
  return store[key] ?? EMPTY_PERSONALIZATION;
}

export function withUser(store: PersonalizationStore, key: string, data: UserPlanPersonalization): PersonalizationStore {
  return { ...store, [key]: data };
}

/** The store without one user's data (used when the account is deleted). */
export function withoutUser(store: PersonalizationStore, key: string): PersonalizationStore {
  return Object.fromEntries(Object.entries(store).filter(([candidate]) => candidate !== key));
}

export function addedClassIds(personalization: UserPlanPersonalization): string[] {
  return personalization.addedClasses.map((item) => item.id);
}

/** Adds a copy of a class from the browser to the plan, or removes it when it is already there. */
export function toggleAddedClass(personalization: UserPlanPersonalization, item: FieldClass): UserPlanPersonalization {
  const has = personalization.addedClasses.some((added) => added.id === item.id);
  if (has) {
    const hidden = personalization.hiddenClassIds;
    return {
      ...personalization,
      addedClasses: personalization.addedClasses.filter((added) => added.id !== item.id),
      // A removed class cannot stay hidden: "Ukryte u Ciebie" would count a class that is not in the plan.
      ...(hidden ? { hiddenClassIds: hidden.filter((id) => id !== item.id) } : {}),
    };
  }
  return {
    ...personalization,
    addedClasses: [...personalization.addedClasses, { ...item, deanGroups: [...item.deanGroups], mine: false }],
  };
}

/** Added classes for the plan: the fresh class from the field plan when it is loaded, the saved copy otherwise. */
export function plannedAdditions(saved: FieldClass[], fresh: FieldClass[]): FieldClass[] {
  const freshById = new Map(fresh.map((item) => [item.id, item]));
  return saved.filter((item) => !item.mine).map((item) => freshById.get(item.id) ?? item);
}

export function findTab(personalization: UserPlanPersonalization, filters: FieldFilters): SavedTab | undefined {
  return personalization.tabs.find((tab) => sameFilters(tab.filters, filters));
}

function nextTabId(tabs: SavedTab[]): string {
  const highest = tabs.reduce((max, tab) => {
    const number = Number(tab.id.replace('tab-', ''));
    return Number.isFinite(number) ? Math.max(max, number) : max;
  }, 0);
  return `tab-${highest + 1}`;
}

/** Saves the filters as a tab; the same filters never make a second tab. */
export function saveTab(
  personalization: UserPlanPersonalization,
  filters: FieldFilters,
  autoAdd: boolean,
  label: string,
): UserPlanPersonalization {
  if (findTab(personalization, filters)) {
    return personalization;
  }
  const tab: SavedTab = { id: nextTabId(personalization.tabs), label, filters: { ...filters }, autoAdd };
  return { ...personalization, tabs: [...personalization.tabs, tab] };
}

export function setTabAutoAdd(
  personalization: UserPlanPersonalization,
  tabId: string,
  autoAdd: boolean,
): UserPlanPersonalization {
  return {
    ...personalization,
    tabs: personalization.tabs.map((tab) => (tab.id === tabId ? { ...tab, autoAdd } : tab)),
  };
}

/** Hides a class (its whole series) from the user's plan, or shows it again. */
export function toggleHiddenClass(personalization: UserPlanPersonalization, classId: string): UserPlanPersonalization {
  const hidden = personalization.hiddenClassIds ?? [];
  return {
    ...personalization,
    hiddenClassIds: hidden.includes(classId) ? hidden.filter((id) => id !== classId) : [...hidden, classId],
  };
}

/** "Przywróć": every hidden class is back in the plan. */
export function restoreHidden(personalization: UserPlanPersonalization): UserPlanPersonalization {
  return { ...personalization, hiddenClassIds: [] };
}
