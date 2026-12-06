import { describe, expect, test } from '@jest/globals';

import { EMPTY_FILTERS, INITIAL_FILTERS } from '@/data/field-plan';
import { OTHER_GROUP_CLASSES } from '@/data/mock-field-plan';
import {
  addedClassIds,
  EMPTY_PERSONALIZATION,
  findTab,
  parsePersonalizationStore,
  PERSONALIZATION_STORAGE_KEY,
  personalizationKey,
  plannedAdditions,
  saveTab,
  serializePersonalizationStore,
  setTabAutoAdd,
  restoreHidden,
  toggleAddedClass,
  toggleHiddenClass,
  userData,
  withoutUser,
  withUser,
} from '@/data/plan-personalization';

const lab = OTHER_GROUP_CLASSES[0];
const exercise = OTHER_GROUP_CLASSES[1];

describe('parsePersonalizationStore', () => {
  test('missing or broken data starts empty', () => {
    expect(parsePersonalizationStore(null)).toEqual({});
    expect(parsePersonalizationStore('nie-json')).toEqual({});
    expect(parsePersonalizationStore('[]')).toEqual({});
    expect(PERSONALIZATION_STORAGE_KEY).toBe('thegoodplanner.plan-personalization.v1');
  });

  test('keeps valid fields and drops broken ones', () => {
    const raw = JSON.stringify({
      'u-1|kasia.w@student.pk.edu.pl': {
        addedClasses: [lab, { ...exercise, kind: 'zly' }, { id: 'bez-pol' }],
        tabs: [
          { id: 'tab-1', label: 'dr Anna Nowak', filters: INITIAL_FILTERS, autoAdd: true },
          { id: 'tab-2', label: 'Bez filtrów' },
          { id: 'tab-3', label: 'Zły typ', filters: { ...EMPTY_FILTERS, kind: 'zly' }, autoAdd: false },
        ],
      },
      'u-4|marek.z@student.pk.edu.pl': { addedClassIds: ['field-gl2-l5-db'], tabs: 'x' },
    });

    expect(parsePersonalizationStore(raw)).toEqual({
      'u-1|kasia.w@student.pk.edu.pl': {
        addedClasses: [lab],
        tabs: [{ id: 'tab-1', label: 'dr Anna Nowak', filters: INITIAL_FILTERS, autoAdd: true }],
      },
      'u-4|marek.z@student.pk.edu.pl': EMPTY_PERSONALIZATION,
    });
  });

  test('saved data reads back the same for each user', () => {
    const store = {
      'u-1|a@student.pk.edu.pl': {
        addedClasses: [lab],
        tabs: [{ id: 'tab-1', label: 'GL2', filters: { ...EMPTY_FILTERS, group: 'GL2' }, autoAdd: false }],
      },
      'u-4|b@student.pk.edu.pl': EMPTY_PERSONALIZATION,
    };
    expect(parsePersonalizationStore(serializePersonalizationStore(store))).toEqual(store);
  });
});

describe('users', () => {
  test('the key joins the id and the e-mail, so a reused mock id does not share data', () => {
    expect(personalizationKey({ id: 'u-5', email: 'ala@student.pk.edu.pl' })).toBe('u-5|ala@student.pk.edu.pl');
    expect(personalizationKey({ id: 'u-5', email: 'bartek@student.pk.edu.pl' })).not.toBe(
      personalizationKey({ id: 'u-5', email: 'ala@student.pk.edu.pl' }),
    );
  });

  test('reading, writing and clearing touch only one user', () => {
    const ala = toggleAddedClass(EMPTY_PERSONALIZATION, lab);
    const bartek = saveTab(EMPTY_PERSONALIZATION, INITIAL_FILTERS, false, 'dr Anna Nowak');
    const store = withUser(withUser({}, 'ala', ala), 'bartek', bartek);

    expect(userData(store, 'ala')).toBe(ala);
    expect(userData(store, 'nikt')).toBe(EMPTY_PERSONALIZATION);
    expect(withoutUser(store, 'ala')).toEqual({ bartek });
    expect(store).toHaveProperty('ala');
  });
});

describe('added classes', () => {
  test('toggling a class keeps a copy of it and then removes it', () => {
    const added = toggleAddedClass(EMPTY_PERSONALIZATION, lab);
    expect(added.addedClasses).toEqual([lab]);
    expect(addedClassIds(added)).toEqual(['field-gl2-l5-db']);
    expect(toggleAddedClass(added, lab).addedClasses).toEqual([]);
    expect(EMPTY_PERSONALIZATION.addedClasses).toEqual([]);
  });

  test('the plan shows the saved copy until the field plan loads, then the fresh class', () => {
    const saved = [lab, exercise];
    const fresh = [{ ...lab, room: 's. 3.12', roomCode: '3.12' }];

    expect(plannedAdditions(saved, [])).toEqual(saved);
    expect(plannedAdditions(saved, fresh)).toEqual([fresh[0], exercise]);
    expect(plannedAdditions([{ ...lab, mine: true }], [])).toEqual([]);
  });
});

describe('tabs', () => {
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
    const start = {
      addedClasses: [],
      tabs: [{ id: 'tab-7', label: 'GL3', filters: { ...EMPTY_FILTERS, group: 'GL3' }, autoAdd: false }],
    };
    expect(saveTab(start, INITIAL_FILTERS, false, 'dr Anna Nowak').tabs[1].id).toBe('tab-8');
  });

  test('the switch changes only the chosen tab', () => {
    const tabs = saveTab(saveTab(EMPTY_PERSONALIZATION, INITIAL_FILTERS, false, 'a'), { ...EMPTY_FILTERS, group: 'GL2' }, false, 'b');
    const changed = setTabAutoAdd(tabs, 'tab-2', true);
    expect(changed.tabs.map((tab) => tab.autoAdd)).toEqual([false, true]);
  });
});

describe('hidden classes', () => {
  test('removing an added class that was hidden drops it from the hidden ones too', () => {
    const hiddenAdded = toggleHiddenClass(toggleAddedClass(EMPTY_PERSONALIZATION, lab), lab.id);
    const removed = toggleAddedClass(hiddenAdded, lab);
    expect(removed.addedClasses).toEqual([]);
    expect(removed.hiddenClassIds).toEqual([]);
  });

  test('hiding and showing a class again', () => {
    const hidden = toggleHiddenClass(EMPTY_PERSONALIZATION, 'mon-1');
    expect(hidden.hiddenClassIds).toEqual(['mon-1']);
    expect(toggleHiddenClass(hidden, 'mon-1').hiddenClassIds).toEqual([]);
  });

  test('restoring brings every hidden class back', () => {
    const two = toggleHiddenClass(toggleHiddenClass(EMPTY_PERSONALIZATION, 'mon-1'), 'tue-2');
    expect(restoreHidden(two).hiddenClassIds).toEqual([]);
  });

  test('hidden classes survive saving and reading the store, other users keep theirs', () => {
    const store = withUser({}, 'u-1|kasia', toggleHiddenClass(EMPTY_PERSONALIZATION, 'mon-1'));
    const read = parsePersonalizationStore(serializePersonalizationStore(store));

    expect(userData(read, 'u-1|kasia').hiddenClassIds).toEqual(['mon-1']);
    expect(userData(read, 'u-4|marek').hiddenClassIds ?? []).toEqual([]);
  });
});
