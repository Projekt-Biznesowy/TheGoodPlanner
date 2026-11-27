import { useState } from 'react';
import { StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { NotificationInbox } from '@/components/notification-inbox';
import { STUDENT_FILTERS } from '@/data/notifications';
import { useTheme } from '@/hooks/use-theme';
import { useNotifications } from '@/state/notifications';

const STUDENT_FOOTER_NOTE =
  'Zmiany od prowadzących są od razu w Twoim planie. Powiadomienia o zmianach przychodzą, gdy masz internet; przypomnienia o zajęciach działają też offline.';

/** Student inbox (Figma "Student · Skrzynka powiadomień"); the starosta sees the same screen. */
export default function StudentNotificationsScreen() {
  const theme = useTheme();
  const { items, status, markRead, markAllRead, reload } = useNotifications();
  const [now] = useState(() => new Date());

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.background }]} edges={['top']}>
      <NotificationInbox
        items={items}
        filters={STUDENT_FILTERS}
        now={now}
        status={status}
        onRetry={reload}
        onMarkRead={markRead}
        onMarkAllRead={markAllRead}
        footerNote={STUDENT_FOOTER_NOTE}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
});
