import { describe, expect, test } from '@jest/globals';

import { EMPTY_FILTERS, INITIAL_FILTERS } from '@/data/field-plan';
import {
  EMPTY_PERSONALIZATION,
  findTab,
  parsePersonalizationStore,
  PERSONALIZATION_STORAGE_KEY,
  saveTab,
  serializePersonalizationStore,
  setTabAutoAdd,
  toggleAddedClass,
} from '@/data/plan-personalization';

describe('parsePersonalizationStore', () => {
  test('missing or broken data starts empty', () => {
    expect(parsePersonalizationStore(null)).toEqual({});
    expect(parsePersonalizationStore('nie-json')).toEqual({});
    expect(parsePersonalizationStore('[]')).toEqual({});
    expect(PERSONALIZATION_STORAGE_KEY).toBe('thegoodplanner.plan-personalization.v1');
  });

  test('keeps valid fields and drops broken ones', () => {
    const raw = JSON.stringify({
      'u-1': {
        addedClassIds: ['field-gl2-l5-db', 7],
        tabs: [
          { id: 'tab-1', label: 'dr Anna Nowak', filters: INITIAL_FILTERS, autoAdd: true },
          { id: 'tab-2', label: 'Bez filtrów' },
          { id: 'tab-3', label: 'Zły typ', filters: { ...EMPTY_FILTERS, kind: 'zly' }, autoAdd: false },
        ],
      },
      'u-4': { addedClassIds: 'x', tabs: 'x' },
    });

    expect(parsePersonalizationStore(raw)).toEqual({
      'u-1': {
        addedClassIds: ['field-gl2-l5-db'],
        tabs: [{ id: 'tab-1', label: 'dr Anna Nowak', filters: INITIAL_FILTERS, autoAdd: true }],
      },
      'u-4': EMPTY_PERSONALIZATION,
    });
  });

  test('saved data reads back the same for each user', () => {
    const store = {
      'u-1': { addedClassIds: ['a'], tabs: [{ id: 'tab-1', label: 'GL2', filters: { ...EMPTY_FILTERS, group: 'GL2' }, autoAdd: false }] },
      'u-4': EMPTY_PERSONALIZATION,
    };
    expect(parsePersonalizationStore(serializePersonalizationStore(store))).toEqual(store);
  });
});

describe('actions', () => {
  test('toggling a class adds it and then removes it', () => {
    const added = toggleAddedClass(EMPTY_PERSONALIZATION, 'field-gl2-l5-db');
    expect(added.addedClassIds).toEqual(['field-gl2-l5-db']);
    expect(toggleAddedClass(added, 'field-gl2-l5-db').addedClassIds).toEqual([]);
    expect(EMPTY_PERSONALIZATION.addedClassIds).toEqual([]);
  });

  test('saving filters creates one tab per filter set', () => {
    const once = saveTab(EMPTY_PERSONALIZATION, INITIAL_FILTERS, true, 'dr Anna Nowak');
    const twice = saveTab(once, INITIAL_FILTERS, false, 'dr Anna Nowak');
    const other = saveTab(twice, { ...EMPTY_FILTERS, group: 'GL2' }, false, 'GL2');

    expect(once.tabs).toEqual([{ id: 'tab-1', label: 'dr Anna Nowak', filters: INITIAL_FILTERS, autoAdd: true }]);
    expect(twice).toBe(once);
    expect(other.tabs.map((tab) => tab.id)).toEqual(['tab-1', 'tab-2']);
    expect(findTab(other, { ...EMPTY_FILTERS, group: 'GL2' })?.id).toBe('tab-2');
    expect(findTab(other, EMPTY_FILTERS)).toBeUndefined();
  });

  test('tab ids stay unique after a tab with a high number', () => {
    const start = { addedClassIds: [], tabs: [{ id: 'tab-7', label: 'GL3', filters: { ...EMPTY_FILTERS, group: 'GL3' }, autoAdd: false }] };
    expect(saveTab(start, INITIAL_FILTERS, false, 'dr Anna Nowak').tabs[1].id).toBe('tab-8');
  });

  test('the switch changes only the chosen tab', () => {
    const tabs = saveTab(saveTab(EMPTY_PERSONALIZATION, INITIAL_FILTERS, false, 'a'), { ...EMPTY_FILTERS, group: 'GL2' }, false, 'b');
    const changed = setTabAutoAdd(tabs, 'tab-2', true);
    expect(changed.tabs.map((tab) => tab.autoAdd)).toEqual([false, true]);
  });
});
