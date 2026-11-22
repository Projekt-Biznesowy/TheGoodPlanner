import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Icon } from '@/components/icon';
import { StatusBadge, changeKindToTone } from '@/components/ui/status-badge';
import { TypeBadge } from '@/components/ui/type-badge';
import { type ClassKindAll, font, Radius, Spacing } from '@/constants/theme';
import type { ChangeKind } from '@/data/mock-schedule';
import { useTheme } from '@/hooks/use-theme';

export interface ClassCardProps {
  startTime: string;
  endTime: string;
  kind: ClassKindAll;
  title: string;
  /** Room and lecturer or group details shown below the title. */
  meta: string;
  changeNotice?: string;
  changeKind?: ChangeKind;
  cancelled?: boolean;
  remote?: boolean;
  onPressTeams?: () => void;
  onPress?: () => void;
  /** Optional action buttons or inline forms rendered inside the bottom of the card. */
  children?: ReactNode;
}

/** Class timeline card from Figma "Elementy UI · Karta zajęć". */
export function ClassCard({
  startTime,
  endTime,
  kind,
  title,
  meta,
  changeNotice,
  changeKind,
  cancelled = false,
  remote = false,
  onPressTeams,
  onPress,
  children,
}: ClassCardProps) {
  const theme = useTheme();
  const hasFooterRow = Boolean(changeNotice || remote || onPressTeams);

  const cardBody = (
    <>
      <View style={styles.header}>
        <TypeBadge kind={kind} />
        <Text
          style={[
            styles.title,
            { color: cancelled ? theme.textSecondary : theme.text },
            cancelled && styles.cancelled,
          ]}>
          {title}
        </Text>
      </View>

      <Text style={[styles.meta, { color: theme.textSecondary }]}>{meta}</Text>

      {hasFooterRow ? (
        <View style={styles.footerRow}>
          <View style={styles.badges}>
            {changeNotice ? <StatusBadge label={changeNotice} tone={changeKindToTone(changeKind)} /> : null}
            {remote ? <StatusBadge label="Zdalnie" tone="success" /> : null}
          </View>
          {onPressTeams ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Dołącz do spotkania Teams: ${title}`}
              onPress={onPressTeams}
              style={({ pressed }) => [
                styles.teamsButton,
                { backgroundColor: theme.primary },
                pressed && styles.pressed,
              ]}>
              <Icon name="video" size={14} color={theme.primaryText} />
              <Text style={[styles.teamsText, { color: theme.primaryText }]}>Teams</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}

      {children}
    </>
  );

  return (
    <View style={styles.row}>
      <View style={styles.timeColumn}>
        <Text style={[styles.startTime, { color: theme.text }]}>{startTime}</Text>
        <Text style={[styles.endTime, { color: theme.textMuted }]}>{endTime}</Text>
      </View>

      {onPress ? (
        <Pressable
          accessibilityRole="button"
          onPress={onPress}
          style={({ pressed }) => [
            styles.card,
            { backgroundColor: theme.surface, borderColor: theme.border },
            pressed && styles.pressed,
          ]}>
          {cardBody}
        </Pressable>
      ) : (
        <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          {cardBody}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.md,
  },
  timeColumn: {
    width: 46,
    paddingTop: 12,
    gap: 2,
  },
  startTime: {
    fontSize: 14,
    ...font(700),
  },
  endTime: {
    fontSize: 12,
    ...font(500),
  },
  card: {
    flex: 1,
    minWidth: 0,
    borderRadius: Radius.xl,
    borderWidth: 1,
    padding: 14,
    gap: 6,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    flexWrap: 'wrap',
  },
  title: {
    fontSize: 15,
    flexShrink: 1,
    ...font(700),
  },
  cancelled: {
    textDecorationLine: 'line-through',
  },
  meta: {
    fontSize: 13,
    ...font(500),
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: Spacing.sm,
    marginTop: 2,
  },
  badges: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    flexShrink: 1,
  },
  teamsButton: {
    height: 28,
    borderRadius: 9,
    paddingHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  teamsText: {
    fontSize: 12,
    ...font(700),
  },
  pressed: {
    opacity: 0.85,
  },
});
