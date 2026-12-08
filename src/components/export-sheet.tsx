import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { Icon } from '@/components/icon';
import { FormError } from '@/components/ui';
import { ClassKindLabels, font, Type } from '@/constants/theme';
import { buildPlanIcs, PLAN_ICS_FILENAME } from '@/data/ics-export';
import { semesterMondays } from '@/data/semester';
import { useRequest } from '@/hooks/use-request';
import { useTheme } from '@/hooks/use-theme';
import { sharePlanFile } from '@/services/plan-export';
import { usePlanRepository } from '@/state/plan-repository';

const EXPORT_ERROR = 'Nie udało się wyeksportować planu. Spróbuj ponownie.';

interface ExportSheetProps {
  visible: boolean;
  onClose: () => void;
}

/**
 * "Eksportuj plan" bottom sheet from the prototype week screen, also opened from Settings.
 * Exports the student's plan for the whole semester as an .ics file; PDF waits for the team's decision (D10).
 */
export function ExportSheet({ visible, onClose }: ExportSheetProps) {
  const theme = useTheme();
  const { days, calendar, daysForWeek } = usePlanRepository();
  const exporting = useRequest();

  const exportIcs = () =>
    exporting.run(async () => {
      if (days.length === 0) {
        throw new Error('Plan is not loaded yet');
      }
      const allSemesterDays = semesterMondays(calendar).flatMap((monday) => daysForWeek(monday).days);
      const content = buildPlanIcs({
        week: allSemesterDays,
        base: [],
        calendar,
        now: new Date(),
        kindLabels: ClassKindLabels,
      });
      await sharePlanFile(content, PLAN_ICS_FILENAME);
      onClose();
    });

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={[styles.backdrop, { backgroundColor: theme.backdrop }]}>
        <Pressable accessibilityLabel="Zamknij" style={styles.dismiss} onPress={onClose} />
        <View accessibilityLabel="Eksport planu" style={[styles.sheet, { backgroundColor: theme.surface }]}>
          <View style={[styles.handle, { backgroundColor: theme.border }]} />
          <Text style={[Type.h3, { color: theme.text }]}>Eksportuj plan</Text>
          <Text style={[styles.lead, { color: theme.textSecondary }]}>
            Plik .ics dodasz do Kalendarza Google, Outlooka lub Apple. Po zmianach w planie pobierz go ponownie.
          </Text>
          {exporting.failed ? <FormError message={EXPORT_ERROR} /> : null}
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ busy: exporting.busy, disabled: exporting.busy }}
            disabled={exporting.busy}
            onPress={() => void exportIcs()}
            style={({ pressed }) => [
              styles.option,
              { backgroundColor: theme.backgroundElement },
              (pressed || exporting.busy) && styles.pressed,
            ]}>
            <Icon name="calPlus" size={22} color={theme.text} />
            <Text style={[styles.optionText, { color: theme.text }]}>Plik .ics do kalendarza</Text>
          </Pressable>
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
  pressed: {
    opacity: 0.7,
  },
});
