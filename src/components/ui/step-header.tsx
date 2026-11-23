import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Icon } from '@/components/icon';
import { font } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

interface StepHeaderProps {
  /** Step counter, e.g. "Krok 1 z 2". */
  step: string;
  backLabel: string;
  onBack: () => void;
}

/** Onboarding header from the prototype (Rejestracja, WyborGrupy): back arrow and the step counter. */
export function StepHeader({ step, backLabel, onBack }: StepHeaderProps) {
  const theme = useTheme();

  return (
    <View style={styles.header}>
      <Pressable accessibilityRole="button" accessibilityLabel={backLabel} onPress={onBack} style={styles.back}>
        <Icon name="left" size={22} color={theme.text} strokeWidth={2} />
      </Pressable>
      <Text style={[styles.step, { color: theme.textSecondary }]}>{step}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    paddingTop: 8,
    paddingHorizontal: 20,
    paddingBottom: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  back: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  step: {
    fontSize: 13,
    ...font(600),
  },
});
