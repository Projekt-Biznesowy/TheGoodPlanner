import { StyleSheet, Text, View } from 'react-native';

import { Icon, type IconName } from '@/components/icon';
import { font, Radius } from '@/constants/theme';
import type { ChangeKind } from '@/data/mock-schedule';
import { useTheme } from '@/hooks/use-theme';

export type StatusTone = 'warning' | 'danger' | 'info' | 'success';

export interface StatusBadgeProps {
  label: string;
  tone?: StatusTone;
  icon?: IconName;
}

/** Maps a schedule change kind to its semantic status badge tone from Figma "Elementy UI · Statusy". */
export function changeKindToTone(kind?: ChangeKind): StatusTone {
  switch (kind) {
    case 'odwolanie':
      return 'danger';
    case 'dodatkowe':
      return 'info';
    default:
      return 'warning';
  }
}

/** Status badge pill from Figma "Elementy UI · Statusy" (changes, remote label, request statuses). */
export function StatusBadge({ label, tone = 'warning', icon }: StatusBadgeProps) {
  const theme = useTheme();

  const colors = {
    warning: { bg: theme.warningSoft, fg: theme.warning },
    danger: { bg: theme.dangerSoft, fg: theme.danger },
    info: { bg: theme.primarySoft, fg: theme.primaryInk },
    success: { bg: theme.successSoft, fg: theme.success },
  }[tone];

  return (
    <View style={[styles.badge, { backgroundColor: colors.bg }]}>
      {icon ? <Icon name={icon} size={13} color={colors.fg} /> : null}
      <Text style={[styles.label, { color: colors.fg }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: Radius.sm,
  },
  label: {
    fontSize: 12,
    ...font(700),
  },
});
