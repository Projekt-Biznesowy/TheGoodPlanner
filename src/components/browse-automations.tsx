import { Pressable, StyleSheet, Text, View } from 'react-native';

import { ToggleSwitch } from '@/components/ui';
import { font, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

interface BrowseAutomationsProps {
  /** True when the current filters are already a saved tab. */
  saved: boolean;
  onSave: () => void;
  autoAdd: boolean;
  onAutoAddChange: (next: boolean) => void;
}

/** "AUTOMATYZACJE" card of the plan browser: save the filters as a plan tab and auto-add new classes. */
export function BrowseAutomations({ saved, onSave, autoAdd, onAutoAddChange }: BrowseAutomationsProps) {
  const theme = useTheme();

  return (
    <View style={styles.section}>
      <Text accessibilityRole="header" style={[styles.sectionTitle, { color: theme.textSecondary }]}>
        AUTOMATYZACJE
      </Text>
      <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
        <View style={styles.row}>
          <Text style={[styles.rowTitle, { color: theme.text }]}>Zapisz filtry jako zakładkę planu</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: saved }}
            disabled={saved}
            onPress={onSave}
            hitSlop={8}>
            <Text style={[styles.action, { color: saved ? theme.success : theme.primaryInk }]}>
              {saved ? 'Zapisano' : 'Zapisz'}
            </Text>
          </Pressable>
        </View>
        <View style={[styles.row, { borderTopWidth: 1, borderTopColor: theme.border }]}>
          <View style={styles.rowTexts}>
            <Text style={[styles.rowTitle, { color: theme.text }]}>Dodawaj nowe zajęcia z filtra</Text>
            <Text style={[Type.small, { color: theme.textSecondary }]}>
              Np. zajęcia dodatkowe prowadzącego trafią same do planu
            </Text>
          </View>
          <ToggleSwitch
            value={autoAdd}
            onValueChange={onAutoAddChange}
            accessibilityLabel="Dodawaj nowe zajęcia z filtra"
          />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: 8,
  },
  sectionTitle: {
    fontSize: 13,
    letterSpacing: 0.52,
    ...font(700),
  },
  card: {
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
  },
  row: {
    minHeight: 60,
    paddingVertical: 10,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  rowTexts: {
    flex: 1,
    gap: 2,
  },
  rowTitle: {
    flexShrink: 1,
    fontSize: 15,
    ...font(600),
  },
  action: {
    fontSize: 15,
    ...font(700),
  },
});
