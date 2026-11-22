import { Pressable, StyleSheet, Text, View } from 'react-native';

import { font, Radius } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export interface SegmentedOption<T> {
  value: T;
  label: string;
}

export interface SegmentedControlProps<T> {
  options: readonly SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  label?: string;
}

/** Segmented control from Figma "Elementy UI · Zakładki i widok / Segment". */
export function SegmentedControl<T>({ options, value, onChange, label }: SegmentedControlProps<T>) {
  const theme = useTheme();

  return (
    <View style={styles.wrapper}>
      {label ? <Text style={[styles.label, { color: theme.textSecondary }]}>{label}</Text> : null}
      <View accessibilityRole="radiogroup" style={[styles.track, { backgroundColor: theme.backgroundElement }]}>
        {options.map((option) => {
          const active = option.value === value;
          return (
            <Pressable
              key={option.label}
              accessibilityRole="radio"
              accessibilityState={{ checked: active }}
              onPress={() => onChange(option.value)}
              style={[
                styles.option,
                active && [styles.activeOption, { backgroundColor: theme.surface, shadowColor: theme.shadow }],
              ]}>
              <Text
                numberOfLines={1}
                style={[styles.optionText, active ? font(700) : font(600), { color: active ? theme.text : theme.textSecondary }]}>
                {option.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    gap: 8,
  },
  label: {
    fontSize: 13,
    ...font(700),
  },
  track: {
    flexDirection: 'row',
    borderRadius: Radius.md,
    padding: 4,
    gap: 4,
  },
  option: {
    flex: 1,
    minHeight: 36,
    borderRadius: 9,
    paddingHorizontal: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  activeOption: {
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 3,
    elevation: 1,
  },
  optionText: {
    fontSize: 13,
  },
});
