import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { Icon, type IconName } from '@/components/icon';
import { font, Radius, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

interface CustomizePlanSheetProps {
  visible: boolean;
  onClose: () => void;
  onNewTab: () => void;
  onAddClasses: () => void;
  /** Left out while the plan is not on screen: there is nothing to hide yet. */
  onHideClasses?: () => void;
}

/** "Dostosuj swój plan" from StudentPlan.dc.html (SCRUM-60). */
export function CustomizePlanSheet({ visible, onClose, onNewTab, onAddClasses, onHideClasses }: CustomizePlanSheetProps) {
  const theme = useTheme();
  const options: { icon: IconName; label: string; onPress: () => void }[] = [
    { icon: 'plus', label: 'Nowa zakładka z filtrem (np. tylko laby)', onPress: onNewTab },
    { icon: 'search', label: 'Dodaj zajęcia z przeglądarki planu', onPress: onAddClasses },
    ...(onHideClasses ? [{ icon: 'eyeoff' as const, label: 'Ukryj zajęcia, na które nie chodzisz', onPress: onHideClasses }] : []),
  ];

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={[styles.backdrop, { backgroundColor: theme.backdrop }]}>
        <Pressable accessibilityLabel="Zamknij" style={styles.dismiss} onPress={onClose} />
        <View accessibilityLabel="Dostosuj swój plan" style={[styles.sheet, { backgroundColor: theme.surface }]}>
          <View style={[styles.handle, { backgroundColor: theme.border }]} />
          <Text style={[Type.h3, { color: theme.text }]}>Dostosuj swój plan</Text>
          <Text style={[styles.lead, { color: theme.textSecondary }]}>
            Plan główny powstaje z Twoich grup. Zakładki i dodane zajęcia widzisz tylko Ty.
          </Text>
          {options.map((option) => (
            <Pressable
              key={option.label}
              accessibilityRole="button"
              onPress={option.onPress}
              style={({ pressed }) => [
                styles.option,
                { backgroundColor: theme.backgroundElement },
                pressed && styles.pressed,
              ]}>
              <Icon name={option.icon} size={22} color={theme.text} />
              <Text style={[styles.optionText, { color: theme.text }]}>{option.label}</Text>
            </Pressable>
          ))}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  dismiss: {
    flex: 1,
  },
  sheet: {
    borderTopLeftRadius: Radius.sheet,
    borderTopRightRadius: Radius.sheet,
    paddingTop: Spacing.md,
    paddingHorizontal: Spacing.xl,
    paddingBottom: Spacing.five + Spacing.half,
    gap: Spacing.two,
  },
  handle: {
    width: 40,
    height: 5,
    borderRadius: 3,
    alignSelf: 'center',
    marginBottom: Spacing.two,
  },
  lead: {
    fontSize: 14,
    lineHeight: 20.3,
    marginBottom: Spacing.one + Spacing.half,
    ...font(400),
  },
  option: {
    minHeight: 56,
    borderRadius: Radius.lg,
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.md + Spacing.half,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  optionText: {
    flex: 1,
    fontSize: 15,
    ...font(600),
  },
  pressed: {
    opacity: 0.7,
  },
});
