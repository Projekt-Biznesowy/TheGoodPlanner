import { Pressable, StyleSheet, Text } from 'react-native';

import { Radius, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export interface FilterChipProps {
  label: string;
  selected: boolean;
  onPress: () => void;
}

/** Filter pill from Figma "Elementy UI · Filtr" (inbox filters, plan browser, plan tabs). */
export function FilterChip({ label, selected, onPress }: FilterChipProps) {
  const theme = useTheme();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[
        styles.chip,
        selected
          ? { backgroundColor: theme.primary, borderColor: theme.primary }
          : { backgroundColor: theme.surface, borderColor: theme.border },
      ]}>
      <Text numberOfLines={1} style={[Type.tab, { color: selected ? theme.primaryText : theme.text }]}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    height: 36,
    paddingHorizontal: 14,
    borderRadius: Radius.xxl,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
