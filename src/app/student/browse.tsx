import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BrowseAutomations } from '@/components/browse-automations';
import { FieldClassCard } from '@/components/field-class-card';
import { EmptyState, ErrorState, LoadingState, ScreenHeader, SelectField, type SelectOption } from '@/components/ui';
import { ClassKindLabels, font, MaxContentWidth, Type } from '@/constants/theme';
import {
  EMPTY_FILTERS,
  fieldCountLabel,
  type FieldFilters,
  filterFieldClasses,
  filterOptions,
  INITIAL_FILTERS,
  sameFilters,
} from '@/data/field-plan';
import type { ClassKind } from '@/data/mock-schedule';
import { useFieldPlan } from '@/hooks/use-field-plan';
import { useTheme } from '@/hooks/use-theme';
import { usePlanPersonalization } from '@/state/plan-personalization';

function withAll<T extends string>(allLabel: string, values: T[], label: (value: T) => string = (value) => value) {
  const options: SelectOption<T | null>[] = [{ value: null, label: allLabel }];
  return options.concat(values.map((value) => ({ value, label: label(value) })));
}

/** Student · Przeglądarka planu (StudentFiltry.dc.html): the whole field plan with filters and saved tabs. */
export default function BrowseScreen() {
  const theme = useTheme();
  const { status, classes, reload } = useFieldPlan();
  const { addedClassIds, tabs, toggleAdded, saveTab, setTabAutoAdd } = usePlanPersonalization();
  const [filters, setFilters] = useState<FieldFilters>(INITIAL_FILTERS);
  const [autoAddDraft, setAutoAddDraft] = useState(false);

  const options = filterOptions(classes);
  const results = filterFieldClasses(classes, filters);
  const savedTab = tabs.find((tab) => sameFilters(tab.filters, filters));
  const autoAdd = savedTab ? savedTab.autoAdd : autoAddDraft;

  const setFilter = <K extends keyof FieldFilters>(key: K, value: FieldFilters[K]) =>
    setFilters((current) => ({ ...current, [key]: value }));

  const changeAutoAdd = (next: boolean) => {
    if (savedTab) {
      setTabAutoAdd(savedTab.id, next);
    } else {
      setAutoAddDraft(next);
    }
  };

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.background }]} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <ScreenHeader eyebrow="Plan całego kierunku z importu PK" title="Przeglądaj plan" />

        {status === 'loading' ? <LoadingState variant="cards" label="Wczytujemy plan kierunku…" count={3} /> : null}

        {status === 'error' ? (
          <ErrorState variant="screen" title="Nie udało się wczytać planu kierunku" onRetry={reload} />
        ) : null}

        {status === 'ready' ? (
          <>
            <View style={styles.filters}>
              <View style={styles.filterRow}>
                <View style={styles.filterCell}>
                  <SelectField
                    label="Grupa"
                    value={filters.group}
                    options={withAll('Wszystkie', options.group)}
                    onChange={(value) => setFilter('group', value)}
                    active={filters.group !== null}
                  />
                </View>
                <View style={styles.filterCell}>
                  <SelectField
                    label="Prowadzący"
                    value={filters.lecturer}
                    options={withAll('Wszyscy', options.lecturer)}
                    onChange={(value) => setFilter('lecturer', value)}
                    active={filters.lecturer !== null}
                  />
                </View>
              </View>
              <View style={styles.filterRow}>
                <View style={styles.filterCell}>
                  <SelectField
                    label="Sala"
                    value={filters.room}
                    options={withAll('Wszystkie', options.room)}
                    onChange={(value) => setFilter('room', value)}
                    active={filters.room !== null}
                  />
                </View>
                <View style={styles.filterCell}>
                  <SelectField
                    label="Typ zajęć"
                    value={filters.kind}
                    options={withAll<ClassKind>('Wszystkie', options.kind, (kind) => ClassKindLabels[kind])}
                    onChange={(value) => setFilter('kind', value)}
                    active={filters.kind !== null}
                  />
                </View>
              </View>
            </View>

            <View style={styles.counterRow}>
              <Text style={[Type.small, { color: theme.textSecondary }]}>{fieldCountLabel(results.length)}</Text>
              <Pressable accessibilityRole="button" hitSlop={8} onPress={() => setFilters(EMPTY_FILTERS)}>
                <Text style={[styles.clear, { color: theme.primaryInk }]}>Wyczyść filtry</Text>
              </Pressable>
            </View>

            {results.length === 0 ? (
              <EmptyState title="Nic nie pasuje do filtrów" description="Zmień jeden z filtrów albo je wyczyść." />
            ) : (
              <View style={styles.results}>
                {results.map((item) => (
                  <FieldClassCard
                    key={item.id}
                    item={item}
                    inPlan={item.mine || addedClassIds.includes(item.id)}
                    onToggle={item.mine ? undefined : () => toggleAdded(item.id)}
                  />
                ))}
              </View>
            )}

            <BrowseAutomations
              saved={savedTab !== undefined}
              onSave={() => saveTab(filters, autoAdd)}
              autoAdd={autoAdd}
              onAutoAddChange={changeAutoAdd}
            />
          </>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  content: {
    alignSelf: 'center',
    width: '100%',
    maxWidth: MaxContentWidth,
    paddingHorizontal: 20,
    paddingBottom: 24,
    gap: 16,
  },
  filters: {
    gap: 10,
  },
  filterRow: {
    flexDirection: 'row',
    gap: 10,
  },
  filterCell: {
    flex: 1,
    minWidth: 0,
  },
  counterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  clear: {
    fontSize: 14,
    ...font(700),
  },
  results: {
    gap: 10,
  },
});
