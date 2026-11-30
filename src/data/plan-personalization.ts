import { type FieldFilters, sameFilters } from '@/data/field-plan';
import type { ClassKind } from '@/data/mock-schedule';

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
  addedClassIds: string[];
  tabs: SavedTab[];
}

export type PersonalizationStore = Record<string, UserPlanPersonalization>;

export const EMPTY_PERSONALIZATION: UserPlanPersonalization = { addedClassIds: [], tabs: [] };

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

function parseUser(value: unknown): UserPlanPersonalization {
  if (!isRecord(value)) {
    return EMPTY_PERSONALIZATION;
  }
  const addedClassIds = Array.isArray(value.addedClassIds)
    ? value.addedClassIds.filter((id): id is string => typeof id === 'string')
    : [];
  const tabs = Array.isArray(value.tabs) ? value.tabs.map(parseTab).filter((tab): tab is SavedTab => tab !== null) : [];
  return { addedClassIds, tabs };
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

/** Adds a class from the browser to the plan, or removes it when it is already there. */
export function toggleAddedClass(personalization: UserPlanPersonalization, classId: string): UserPlanPersonalization {
  const has = personalization.addedClassIds.includes(classId);
  return {
    ...personalization,
    addedClassIds: has
      ? personalization.addedClassIds.filter((id) => id !== classId)
      : [...personalization.addedClassIds, classId],
  };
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
