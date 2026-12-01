import { Pressable, StyleSheet, Text, View } from 'react-native';

import { TypeBadge } from '@/components/ui';
import { font, Radius, Type } from '@/constants/theme';
import { resultMeta } from '@/data/field-plan';
import { useTheme } from '@/hooks/use-theme';
import type { FieldClass } from '@/services/field-plan';

interface FieldClassCardProps {
  item: FieldClass;
  /** True when the class is in the student's plan: their own group or added from the browser. */
  inPlan: boolean;
  /** Missing for the student's own classes, which cannot be removed here. */
  onToggle?: () => void;
}

/** Result card of the plan browser (StudentFiltry.dc.html) with "Dodaj" / "W planie". */
export function FieldClassCard({ item, inPlan, onToggle }: FieldClassCardProps) {
  const theme = useTheme();
  const label = inPlan ? 'W planie' : 'Dodaj';
  const colors = inPlan
    ? { backgroundColor: theme.successSoft, color: theme.success }
    : { backgroundColor: theme.primarySoft, color: theme.primaryInk };

  return (
    <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
      <View style={styles.texts}>
        <View style={styles.titleRow}>
          <TypeBadge kind={item.kind} />
          <Text style={[styles.title, { color: theme.text }]} numberOfLines={2}>
            {item.title}
          </Text>
        </View>
        <Text style={[Type.small, { color: theme.textSecondary }]}>{resultMeta(item)}</Text>
        <Text style={[Type.small, { color: theme.textSecondary }]}>{item.lecturer}</Text>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${item.title}, ${item.groupLabel}`}
        accessibilityState={{ disabled: !onToggle, selected: inPlan }}
        disabled={!onToggle}
        onPress={onToggle}
        style={({ pressed }) => [styles.action, { backgroundColor: colors.backgroundColor }, pressed && styles.pressed]}>
        <Text style={[styles.actionText, { color: colors.color }]}>{label}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  texts: {
    flex: 1,
    gap: 4,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  title: {
    flex: 1,
    fontSize: 15,
    ...font(700),
  },
  action: {
    minHeight: 36,
    paddingHorizontal: 14,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionText: {
    fontSize: 13,
    ...font(700),
  },
  pressed: {
    opacity: 0.85,
  },
});
