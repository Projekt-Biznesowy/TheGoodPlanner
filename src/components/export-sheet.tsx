import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { Icon, type IconName } from '@/components/icon';
import { font, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

const OPTIONS: { icon: IconName; label: string }[] = [
  { icon: 'calPlus', label: 'Plik .ics do kalendarza' },
  { icon: 'file', label: 'Jako PDF (ten tydzień)' },
];

interface ExportSheetProps {
  visible: boolean;
  onClose: () => void;
}

/** "Eksportuj plan" bottom sheet from the prototype week screen. Export itself is out of this PoC. */
export function ExportSheet({ visible, onClose }: ExportSheetProps) {
  const theme = useTheme();

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable accessibilityLabel="Zamknij" style={styles.dismiss} onPress={onClose} />
        <View accessibilityLabel="Eksport planu" style={[styles.sheet, { backgroundColor: theme.surface }]}>
          <View style={[styles.handle, { backgroundColor: theme.border }]} />
          <Text style={[Type.h3, { color: theme.text }]}>Eksportuj plan</Text>
          <Text style={[styles.lead, { color: theme.textSecondary }]}>
            Plik .ics dodasz do Kalendarza Google, Outlooka lub Apple. Po zmianach w planie pobierz go ponownie.
          </Text>
          {OPTIONS.map((option) => (
            <Pressable
              key={option.label}
              accessibilityRole="button"
              onPress={onClose}
              style={[styles.option, { backgroundColor: theme.backgroundElement }]}>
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
    backgroundColor: 'rgba(5, 12, 24, 0.45)',
    justifyContent: 'flex-end',
  },
  dismiss: {
    flex: 1,
  },
  sheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingTop: 12,
    paddingHorizontal: 20,
    paddingBottom: 34,
    gap: 8,
  },
  handle: {
    width: 40,
    height: 5,
    borderRadius: 3,
    alignSelf: 'center',
    marginBottom: 8,
  },
  lead: {
    fontSize: 14,
    lineHeight: 20.3,
    marginBottom: 6,
    ...font(400),
  },
  option: {
    minHeight: 56,
    borderRadius: 14,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  optionText: {
    fontSize: 15,
    ...font(600),
  },
});
