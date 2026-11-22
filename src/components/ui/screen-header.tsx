import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { font, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export interface ScreenHeaderProps {
  /** Small line above the main title (date, role, or section context). */
  eyebrow?: string;
  title: string;
  /** Optional line below the title (e.g. assigned user groups). */
  subtitle?: string;
  /** Optional right-side action button (plus, export, notification bell). */
  right?: ReactNode;
}

/** Shared top-level screen header matching the Figma mobile screens. */
export function ScreenHeader({ eyebrow, title, subtitle, right }: ScreenHeaderProps) {
  const theme = useTheme();

  return (
    <View style={styles.row}>
      <View style={styles.texts}>
        {eyebrow ? <Text style={[styles.eyebrow, { color: theme.textSecondary }]}>{eyebrow}</Text> : null}
        <Text style={[Type.h1, { color: theme.text }]}>{title}</Text>
        {subtitle ? <Text style={[styles.subtitle, { color: theme.textSecondary }]}>{subtitle}</Text> : null}
      </View>
      {right ? <View style={styles.right}>{right}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  texts: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  eyebrow: {
    fontSize: 13,
    ...font(600),
  },
  subtitle: {
    fontSize: 13,
    marginTop: 2,
    ...font(500),
  },
  right: {
    marginTop: 4,
  },
});
