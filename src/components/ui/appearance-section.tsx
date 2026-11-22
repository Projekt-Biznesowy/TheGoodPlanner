import { StyleSheet, Text, View } from 'react-native';

import { SegmentedControl } from '@/components/ui/segmented-control';
import { font, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { type ThemePreference, useThemePreference } from '@/state/theme-preference';

const APPEARANCE_OPTIONS: readonly { value: ThemePreference; label: string }[] = [
  { value: 'light', label: 'Jasny' },
  { value: 'dark', label: 'Ciemny' },
  { value: 'system', label: 'Systemowy' },
];

/** "WYGLĄD" appearance selector from Figma Settings screens (Jasny / Ciemny / Systemowy). */
export function AppearanceSection() {
  const theme = useTheme();
  const { preference, setPreference } = useThemePreference();

  return (
    <View style={styles.section}>
      <Text style={[styles.sectionTitle, { color: theme.textSecondary }]}>WYGLĄD</Text>
      <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
        <SegmentedControl options={APPEARANCE_OPTIONS} value={preference} onChange={setPreference} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: Spacing.sm,
  },
  sectionTitle: {
    fontSize: 13,
    letterSpacing: 0.52,
    ...font(700),
  },
  card: {
    borderRadius: Radius.xl,
    borderWidth: 1,
    padding: Spacing.md,
  },
});
