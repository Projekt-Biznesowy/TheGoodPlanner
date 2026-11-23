import { StyleSheet, Text } from 'react-native';

import { ClassKindColors, ClassKindLabels, type ClassKindAll, font } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/** Class type badge from Figma "Elementy UI · Typ zajęć". */
export function TypeBadge({ kind }: { kind: ClassKindAll }) {
  const theme = useTheme();
  const colors = ClassKindColors[kind];

  return (
    <Text style={[styles.badge, { backgroundColor: theme[colors.bg], color: theme[colors.text] }]}>{ClassKindLabels[kind]}</Text>
  );
}

const styles = StyleSheet.create({
  badge: {
    alignSelf: 'flex-start',
    fontSize: 11,
    letterSpacing: 0.44,
    paddingVertical: 3,
    paddingHorizontal: 7,
    borderRadius: 6,
    overflow: 'hidden',
    ...font(800),
  },
});
