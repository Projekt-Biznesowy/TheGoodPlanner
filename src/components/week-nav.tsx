import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Icon } from '@/components/icon';
import { font, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

interface WeekNavProps {
  /** Missing on the first week of the semester (the button is disabled). */
  onPrevious?: () => void;
  /** Missing on the last week of the semester. */
  onNext?: () => void;
  /** Missing while the current week is shown (the button is hidden). */
  onCurrent?: () => void;
}

/** Week navigation above the week grid: previous, current and next week of the semester. */
export function WeekNav({ onPrevious, onNext, onCurrent }: WeekNavProps) {
  const theme = useTheme();

  return (
    <View style={styles.row}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Poprzedni tydzień"
        accessibilityState={{ disabled: !onPrevious }}
        disabled={!onPrevious}
        onPress={onPrevious}
        style={({ pressed }) => [styles.step, !onPrevious && styles.disabled, pressed && styles.pressed]}>
        <Icon name="left" size={18} color={theme.text} />
        <Text style={[styles.stepText, { color: theme.text }]}>Poprzedni</Text>
      </Pressable>

      {onCurrent ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Bieżący tydzień"
          onPress={onCurrent}
          style={({ pressed }) => [styles.current, { backgroundColor: theme.primarySoft }, pressed && styles.pressed]}>
          <Text style={[styles.currentText, { color: theme.primaryInk }]}>Bieżący</Text>
        </Pressable>
      ) : null}

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Następny tydzień"
        accessibilityState={{ disabled: !onNext }}
        disabled={!onNext}
        onPress={onNext}
        style={({ pressed }) => [styles.step, !onNext && styles.disabled, pressed && styles.pressed]}>
        <Text style={[styles.stepText, { color: theme.text }]}>Następny</Text>
        <Icon name="right" size={18} color={theme.text} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  step: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: 36,
    paddingVertical: 6,
  },
  stepText: {
    fontSize: 13,
    ...font(600),
  },
  current: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 16,
  },
  currentText: {
    fontSize: 13,
    ...font(700),
  },
  disabled: {
    opacity: 0.35,
  },
  pressed: {
    opacity: 0.7,
  },
});
