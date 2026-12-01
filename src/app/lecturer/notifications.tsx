import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Icon } from '@/components/icon';
import { NotificationInbox } from '@/components/notification-inbox';
import { BackHeader } from '@/components/ui';
import { font, MaxContentWidth, Radius } from '@/constants/theme';
import {
  LECTURER_FILTERS,
  LECTURER_FOOTER_NOTE,
  LECTURER_PROPOSALS_BANNER_SUBTITLE,
  waitingProposalsBannerTitle,
} from '@/data/notifications';
import { useTheme } from '@/hooks/use-theme';
import { useNotifications } from '@/state/notifications';
import { useRoomProposals } from '@/state/room-proposals';

/** Lecturer inbox (Figma "Prowadzący · Powiadomienia", SCRUM-70). */
export default function LecturerNotificationsScreen() {
  const theme = useTheme();
  const { items, status, markRead, markAllRead, reload } = useNotifications();
  const { pendingCount } = useRoomProposals();
  const [now] = useState(() => new Date());

  const back = () => (router.canGoBack() ? router.back() : router.replace('/lecturer'));
  const bannerTitle = waitingProposalsBannerTitle(pendingCount);

  const proposalsBanner = bannerTitle ? (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={`${bannerTitle}. ${LECTURER_PROPOSALS_BANNER_SUBTITLE}`}
      onPress={() => router.push('/lecturer/proposals')}
      style={({ pressed }) => [
        styles.banner,
        { backgroundColor: theme.warningSoft },
        pressed && styles.pressed,
      ]}>
      <View style={[styles.bannerCount, { backgroundColor: theme.warning }]}>
        <Text style={[styles.bannerCountText, { color: theme.onWarning }]}>{pendingCount}</Text>
      </View>
      <View style={styles.bannerTexts}>
        <Text style={[styles.bannerTitle, { color: theme.text }]}>{bannerTitle}</Text>
        <Text style={[styles.bannerSubtitle, { color: theme.textSecondary }]}>
          {LECTURER_PROPOSALS_BANNER_SUBTITLE}
        </Text>
      </View>
      <Icon name="right" size={20} color={theme.text} strokeWidth={2} />
    </Pressable>
  ) : null;

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.background }]} edges={['top', 'bottom']}>
      <View style={styles.shellWidth}>
        <BackHeader
          title="Powiadomienia"
          subtitle="Propozycje sal i potwierdzenia zmian"
          backLabel="Wróć do planu"
          onBack={back}
        />
      </View>
      <NotificationInbox
        hideTitle
        items={items}
        filters={LECTURER_FILTERS}
        now={now}
        status={status}
        onRetry={reload}
        onMarkRead={markRead}
        onMarkAllRead={markAllRead}
        banner={proposalsBanner}
        footerNote={LECTURER_FOOTER_NOTE}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  shellWidth: {
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
  },
  banner: {
    borderRadius: Radius.xl,
    paddingVertical: 14,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 4,
  },
  bannerCount: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bannerCountText: {
    fontSize: 16,
    ...font(800),
  },
  bannerTexts: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  bannerTitle: {
    fontSize: 15,
    ...font(700),
  },
  bannerSubtitle: {
    fontSize: 13,
    ...font(400),
  },
  pressed: {
    opacity: 0.85,
  },
});
