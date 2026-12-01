import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Icon } from '@/components/icon';
import {
  Button,
  EmptyState,
  ErrorState,
  LoadingState,
  OfflineBanner,
  ScreenHeader,
  StatusBadge,
  TypeBadge,
} from '@/components/ui';
import { font, MaxContentWidth, Radius } from '@/constants/theme';
import { formatNotificationTime } from '@/data/notifications';
import {
  formatRoomTransition,
  PROPOSALS_INFO_NOTE,
  proposalScopeLabel,
  proposalStatusMeta,
  splitProposalsByStatus,
} from '@/data/room-proposals';
import { useNetworkStatus } from '@/hooks/use-network-status';
import { useTheme } from '@/hooks/use-theme';
import type { RoomProposal } from '@/services/room-proposals';
import { useRoomProposals } from '@/state/room-proposals';
import { useSession } from '@/state/session';

/** Lecturer room change proposals screen (Figma "Prowadzący · Propozycje sal", SCRUM-68). */
export default function LecturerProposalsScreen() {
  const theme = useTheme();
  const { user } = useSession();
  const { isOffline } = useNetworkStatus();
  const { items, status, busyIds, actionError, accept, reject, clearActionError, reload } = useRoomProposals();
  const [now] = useState(() => new Date());

  const { pending, decided } = splitProposalsByStatus(items);
  const eyebrow = user?.name ? `${user.name} · decyzja należy do Ciebie` : 'Prowadzący · decyzja należy do Ciebie';

  const renderCard = (proposal: RoomProposal) => {
    const isPending = proposal.status === 'pending';
    const isBusy = busyIds.includes(proposal.id);
    const meta = proposalStatusMeta(proposal.status, 'lecturer');
    const when = formatNotificationTime(proposal.createdAt, now);

    return (
      <View
        key={proposal.id}
        style={[
          styles.card,
          isPending
            ? { backgroundColor: theme.surface, borderColor: theme.border }
            : [styles.decidedCard, { backgroundColor: theme.backgroundElement, borderColor: theme.border }],
        ]}>
        <View style={styles.cardTop}>
          <StatusBadge label={meta.label} tone={meta.tone} />
          <Text style={[styles.timestamp, { color: theme.textSecondary }]}>{when}</Text>
        </View>

        <View style={styles.classRow}>
          <TypeBadge kind={proposal.classKind} />
          <Text style={[styles.classTitle, { color: theme.text }]}>
            {proposal.classTitle} · {proposal.groupCode}
          </Text>
        </View>

        <Text style={[styles.dateText, { color: theme.textSecondary }]}>
          {proposal.dateLabel} · {proposalScopeLabel(proposal.scope)}
        </Text>

        <View
          style={[
            styles.roomPill,
            { backgroundColor: isPending ? theme.primarySoft : theme.surface },
          ]}>
          <Text style={[styles.roomPillText, { color: isPending ? theme.primaryInk : theme.textSecondary }]}>
            {formatRoomTransition(proposal)}
          </Text>
        </View>

        <Text style={[styles.reason, { color: theme.text }]}>{proposal.reason}</Text>

        <Text style={[styles.proposer, { color: theme.textSecondary }]}>
          Proponuje: {proposal.proposerName}, starosta {proposal.groupCode}
        </Text>

        {isPending ? (
          <View style={styles.actions}>
            <Button
              label="Przyjmij i zmień salę"
              variant="primary"
              height={46}
              fontSize={14}
              disabled={isOffline}
              loading={isBusy}
              onPress={() => void accept(proposal.id)}
            />
            <Button
              label="Odrzuć"
              variant="secondary"
              height={44}
              fontSize={14}
              disabled={isOffline || isBusy}
              onPress={() => void reject(proposal.id)}
            />
          </View>
        ) : null}
      </View>
    );
  };

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.background }]} edges={['top']}>
      <View style={styles.headerWrap}>
        <ScreenHeader eyebrow={eyebrow} title="Propozycje sal" />
      </View>

      {status === 'loading' ? (
        <ScrollView contentContainerStyle={styles.main}>
          <LoadingState variant="cards" label="Ładowanie propozycji sal…" count={3} />
        </ScrollView>
      ) : status === 'error' ? (
        <View style={styles.centerState}>
          <ErrorState
            variant="screen"
            title="Nie udało się pobrać propozycji sal"
            description="Sprawdź połączenie z internetem i spróbuj ponownie."
            onRetry={reload}
          />
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.main} showsVerticalScrollIndicator={false}>
          {isOffline ? (
            <OfflineBanner
              title="Jesteś offline"
              message="Aby przyjąć lub odrzucić propozycję sali, połącz się z internetem."
            />
          ) : actionError ? (
            <ErrorState
              variant="banner"
              title="Nie udało się zapisać decyzji"
              description={actionError}
              retryLabel="Zamknij"
              onRetry={clearActionError}
            />
          ) : null}

          <View style={[styles.infoBox, { backgroundColor: theme.primarySoft }]}>
            <Icon name="info" size={18} color={theme.primaryInk} />
            <Text style={[styles.infoText, { color: theme.primaryInk }]}>{PROPOSALS_INFO_NOTE}</Text>
          </View>

          {pending.length === 0 ? (
            <EmptyState
              icon="inbox"
              tone="success"
              title="Brak oczekujących propozycji"
              description="Wszystkie propozycje zmiany sali od starostów zostały rozpatrzone."
            />
          ) : (
            <View style={styles.section}>{pending.map(renderCard)}</View>
          )}

          {decided.length > 0 ? (
            <View style={styles.section}>
              <Text accessibilityRole="header" style={[styles.sectionTitle, { color: theme.textSecondary }]}>
                ROZPATRZONE
              </Text>
              {decided.map(renderCard)}
            </View>
          ) : null}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  headerWrap: {
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    paddingTop: 8,
    paddingHorizontal: 20,
    paddingBottom: 12,
  },
  main: {
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    paddingTop: 4,
    paddingHorizontal: 20,
    paddingBottom: 24,
    gap: 14,
  },
  centerState: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  infoBox: {
    borderRadius: Radius.lg,
    paddingVertical: 12,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  infoText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18.85,
    ...font(600),
  },
  section: {
    gap: 12,
  },
  sectionTitle: {
    fontSize: 12,
    letterSpacing: 0.6,
    marginTop: 6,
    ...font(700),
  },
  card: {
    borderRadius: Radius.xxl,
    borderWidth: 1,
    padding: 16,
    gap: 10,
  },
  decidedCard: {
    opacity: 0.85,
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  timestamp: {
    fontSize: 12,
    ...font(400),
  },
  classRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  classTitle: {
    fontSize: 16,
    flexShrink: 1,
    ...font(800),
  },
  dateText: {
    fontSize: 13,
    ...font(500),
  },
  roomPill: {
    alignSelf: 'flex-start',
    borderRadius: Radius.md,
    paddingVertical: 7,
    paddingHorizontal: 12,
  },
  roomPillText: {
    fontSize: 14,
    ...font(700),
  },
  reason: {
    fontSize: 14,
    lineHeight: 20.3,
    ...font(400),
  },
  proposer: {
    fontSize: 12,
    ...font(500),
  },
  actions: {
    gap: 8,
    marginTop: 4,
  },
});
