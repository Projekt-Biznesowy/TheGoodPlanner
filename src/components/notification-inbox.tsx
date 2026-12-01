import { type ReactNode, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Button, FilterChip } from '@/components/ui';
import { font, MaxContentWidth, Type } from '@/constants/theme';
import {
  countUnread,
  filterNotifications,
  formatNotificationTime,
  NOTIFICATION_KINDS,
  type NotificationFilter,
  type NotificationFilterId,
  type NotificationTone,
  unreadLabel,
} from '@/data/notifications';
import { useTheme } from '@/hooks/use-theme';
import type { AppNotification } from '@/services/notifications-types';

export interface NotificationInboxProps {
  items: AppNotification[];
  /** Filter chips of the role variant; the first one is selected at start. */
  filters: NotificationFilter[];
  now: Date;
  status: 'loading' | 'ready' | 'error';
  onRetry: () => void;
  onMarkRead: (id: string) => void;
  onMarkAllRead: () => void;
  /** Optional block above the list, e.g. the lecturer's waiting room proposals. */
  banner?: ReactNode;
  footerNote: string;
  /** Hide the top h1 "Powiadomienia" title when rendered under a BackHeader. */
  hideTitle?: boolean;
}

type Theme = ReturnType<typeof useTheme>;

function toneColors(tone: NotificationTone, theme: Theme): { bg: string; fg: string } {
  switch (tone) {
    case 'warning':
      return { bg: theme.warningSoft, fg: theme.warning };
    case 'danger':
      return { bg: theme.dangerSoft, fg: theme.danger };
    case 'success':
      return { bg: theme.successSoft, fg: theme.success };
    case 'info':
      return { bg: theme.primarySoft, fg: theme.primaryInk };
    default:
      return { bg: theme.backgroundElement, fg: theme.text };
  }
}

/** Notification inbox from StudentPowiadomienia.dc.html, shared by every role; role variants come through props. */
export function NotificationInbox({
  items,
  filters,
  now,
  status,
  onRetry,
  onMarkRead,
  onMarkAllRead,
  banner,
  footerNote,
  hideTitle = false,
}: NotificationInboxProps) {
  const theme = useTheme();
  const [filter, setFilter] = useState<NotificationFilterId>(filters[0]?.id ?? 'all');
  const unread = countUnread(items);
  const visible = filterNotifications(items, filter);

  return (
    <View style={styles.wrapper}>
      <View style={styles.header}>
        <View style={styles.titleRow}>
          {hideTitle ? (
            <Text style={[styles.counter, { color: unread ? theme.primaryInk : theme.textSecondary }]}>
              {unreadLabel(unread)}
            </Text>
          ) : (
            <Text accessibilityRole="header" style={[Type.h1, { color: theme.text }]}>
              Powiadomienia
            </Text>
          )}
          <Pressable accessibilityRole="button" onPress={onMarkAllRead} style={styles.markAll}>
            <Text style={[styles.markAllText, { color: theme.primaryInk }]}>Przeczytaj wszystkie</Text>
          </Pressable>
        </View>
        {hideTitle ? null : (
          <Text style={[styles.counter, { color: unread ? theme.primaryInk : theme.textSecondary }]}>
            {unreadLabel(unread)}
          </Text>
        )}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          {filters.map((option) => (
            <FilterChip
              key={option.id}
              label={option.label}
              selected={option.id === filter}
              onPress={() => setFilter(option.id)}
            />
          ))}
        </ScrollView>
      </View>

      {status === 'loading' ? (
        <View style={styles.state}>
          <ActivityIndicator color={theme.primary} />
          <Text style={[styles.stateText, { color: theme.textSecondary }]}>Ładowanie powiadomień…</Text>
        </View>
      ) : status === 'error' ? (
        <View style={styles.state}>
          <Text style={[styles.stateText, { color: theme.text }]}>Nie udało się pobrać powiadomień.</Text>
          <Button label="Spróbuj ponownie" variant="secondary" height={44} onPress={onRetry} />
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.list} showsVerticalScrollIndicator={false}>
          {banner}
          {visible.length === 0 ? (
            <Text style={[styles.empty, { color: theme.textSecondary }]}>Brak powiadomień w tym widoku.</Text>
          ) : (
            visible.map((item) => {
              const isRead = item.readAt !== null;
              const kind = NOTIFICATION_KINDS[item.kind];
              const tag = toneColors(kind.tone, theme);
              return (
                <Pressable
                  key={item.id}
                  accessibilityRole="button"
                  accessibilityLabel={`${isRead ? 'Przeczytane' : 'Nieprzeczytane'}: ${item.title}`}
                  onPress={() => onMarkRead(item.id)}
                  style={[
                    styles.item,
                    isRead
                      ? { backgroundColor: theme.surface, borderColor: theme.border }
                      : { backgroundColor: theme.unreadSurface, borderColor: theme.primary },
                  ]}>
                  <View style={styles.dotColumn}>
                    {isRead ? null : <View style={[styles.dot, { backgroundColor: theme.primary }]} />}
                  </View>
                  <View style={styles.content}>
                    <View style={styles.tagRow}>
                      <Text style={[Type.badge, styles.tag, { backgroundColor: tag.bg, color: tag.fg }]}>{kind.label}</Text>
                      <Text style={[styles.time, { color: theme.textSecondary }]}>
                        {formatNotificationTime(item.createdAt, now)}
                      </Text>
                    </View>
                    <Text style={[styles.title, isRead ? font(600) : font(800), { color: theme.text }]}>{item.title}</Text>
                    <Text style={[styles.body, { color: theme.text }]}>{item.body}</Text>
                    <Text style={[styles.source, { color: theme.textSecondary }]}>{item.source}</Text>
                  </View>
                </Pressable>
              );
            })
          )}
          <Text style={[styles.footer, { color: theme.textSecondary }]}>{footerNote}</Text>
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    flex: 1,
    alignSelf: 'center',
    width: '100%',
    maxWidth: MaxContentWidth,
  },
  header: {
    paddingTop: 8,
    paddingHorizontal: 20,
    paddingBottom: 12,
    gap: 12,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: 8,
  },
  markAll: {
    height: 32,
    paddingHorizontal: 8,
    justifyContent: 'center',
  },
  markAllText: {
    fontSize: 13,
    ...font(700),
  },
  counter: {
    fontSize: 13,
    ...font(700),
  },
  chips: {
    gap: 8,
  },
  list: {
    paddingTop: 4,
    paddingHorizontal: 20,
    paddingBottom: 20,
    gap: 10,
  },
  item: {
    flexDirection: 'row',
    gap: 12,
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
  },
  dotColumn: {
    width: 10,
    paddingTop: 6,
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  content: {
    flex: 1,
    minWidth: 0,
    gap: 6,
  },
  tagRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  tag: {
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
    overflow: 'hidden',
  },
  time: {
    marginLeft: 'auto',
    fontSize: 12,
    ...font(400),
  },
  title: {
    fontSize: 15,
    lineHeight: 19.5,
  },
  body: {
    fontSize: 14,
    lineHeight: 20.3,
    ...font(400),
  },
  source: {
    fontSize: 12,
    ...font(400),
  },
  footer: {
    marginTop: 6,
    fontSize: 13,
    lineHeight: 19.5,
    textAlign: 'center',
    ...font(400),
  },
  empty: {
    paddingVertical: 24,
    fontSize: 14,
    textAlign: 'center',
    ...font(500),
  },
  state: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
    paddingHorizontal: 20,
  },
  stateText: {
    fontSize: 14,
    textAlign: 'center',
    ...font(500),
  },
});
