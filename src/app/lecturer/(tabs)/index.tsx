import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Icon } from '@/components/icon';
import { ClassCard, ErrorState, LoadingState, OfflineBanner, ScreenHeader, TextField, TypeBadge } from '@/components/ui';
import { formatOfflineTimestamp } from '@/components/ui/offline-banner';
import { font, MaxContentWidth } from '@/constants/theme';
import { initialPlanFetchErrorCopy, isNonNetworkPlanError } from '@/data/day-plan';
import {
  bellAccessibilityLabel,
  canRemoveTeamsLink,
  proposalsCardAccessibilityLabel,
  savedTeamsUrlFor,
  submitTeamsEditor,
  teamsButtonLabel,
  type TeamsEditorState,
  toggleTeamsEditor,
  updateTeamsDraft,
} from '@/data/lecturer-plan';
import { LECTURER_LATER, LECTURER_NOW, lecturerHeader } from '@/data/mock-lecturer';
import { badgeFor } from '@/data/notifications';
import { pendingProposalsSubtitle } from '@/data/room-proposals';
import { useTheme } from '@/hooks/use-theme';
import { useNotifications } from '@/state/notifications';
import { usePlanRepository } from '@/state/plan-repository';
import { useRoomProposals } from '@/state/room-proposals';

/** Lecturer's plan from ProwadzacyPlan.dc.html (Figma "Prowadzący · Plan dnia i link Teams"). */
export default function LecturerPlanScreen() {
  const theme = useTheme();
  const repo = usePlanRepository();
  const { days, setTeamsUrl } = repo;
  const { unreadCount } = useNotifications();
  const { items: proposals, pendingCount } = useRoomProposals();
  const [teamsEditor, setTeamsEditor] = useState<TeamsEditorState | null>(null);

  const openChange = () => router.push('/lecturer/change');
  const unreadBadge = badgeFor(unreadCount);
  const proposalsSubtitle = pendingProposalsSubtitle(proposals);
  const hasPendingProposals = pendingCount > 0;
  const viewState = repo.viewState;
  const showsPlan = (viewState === 'ready' || viewState === 'offline' || viewState === 'error') && days.length > 0;
  const savedAtLabel = formatOfflineTimestamp(repo.bannerTimestamp);
  const isVersionStale = repo.staleReason === 'version-mismatch';
  const initialFetchError = initialPlanFetchErrorCopy(repo.errorCode);
  const headerEyebrow = days.length > 0 ? lecturerHeader(days) : 'Plan prowadzącego · dr Anna Nowak';

  const handleSaveTeams = (classId: string | null) => {
    if (!teamsEditor) {
      return;
    }
    const result = submitTeamsEditor(teamsEditor, classId);
    if (!result.ok) {
      setTeamsEditor(result.editor);
      return;
    }
    setTeamsUrl(result.classId, result.url);
    setTeamsEditor(null);
  };

  const handleRemoveTeams = (classId: string | null) => {
    if (!classId) {
      return;
    }
    setTeamsUrl(classId, '');
    setTeamsEditor(null);
  };

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.background }]} edges={['top']}>
      <View style={styles.headerWrap}>
        <ScreenHeader
          eyebrow={headerEyebrow}
          title="Mój plan"
          right={
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={bellAccessibilityLabel(unreadCount)}
              onPress={() => router.push('/lecturer/notifications')}
              style={[styles.bell, { backgroundColor: theme.primarySoft }]}>
              <Icon name="bell" size={22} color={theme.primaryInk} />
              {unreadBadge !== undefined ? (
                <View style={[styles.bellBadge, { backgroundColor: theme.danger }]}>
                  <Text style={[styles.bellBadgeText, { color: theme.badgeText }]}>{unreadBadge}</Text>
                </View>
              ) : null}
            </Pressable>
          }
        />
      </View>

      <ScrollView
        contentContainerStyle={styles.main}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={repo.isRefreshing}
            onRefresh={() => void repo.refresh({ reason: 'manual', force: true })}
            tintColor={theme.primary}
            colors={[theme.primary]}
          />
        }>
        {viewState === 'loading' ? (
          <LoadingState
            label="Pobieramy Twój plan…"
            hint="Po pobraniu plan zapisze się na telefonie i będzie działał też bez internetu."
          />
        ) : null}
        {viewState === 'no-network' ? (
          repo.lecturerNotLinked ? (
            <ErrorState
              variant="screen"
              title="Konto niepowiązane z planem"
              description="Twoje konto prowadzącego nie jest jeszcze powiązane z planem zajęć. Skontaktuj się z administratorem."
              onRetry={() => void repo.retry()}
              retrying={repo.retrying}
            />
          ) : !repo.isOffline && isNonNetworkPlanError(repo.errorCode) ? (
            <ErrorState
              variant="screen"
              title={initialFetchError.title}
              description={initialFetchError.description}
              onRetry={() => void repo.retry()}
              retrying={repo.retrying}
            />
          ) : (
            <ErrorState
              variant="screen"
              icon="wifioff"
              title="Brak połączenia z internetem"
              description="Pierwsze pobranie planu wymaga internetu. Potem plan zapisze się na telefonie i będzie działał też offline."
              onRetry={() => void repo.retry()}
              retrying={repo.retrying}
            />
          )
        ) : null}
        {viewState === 'offline' ? (
          <OfflineBanner
            title={isVersionStale ? 'Plan może być nieaktualny' : undefined}
            storedAt={repo.bannerTimestamp}
            message={
              isVersionStale
                ? `Plan na serwerze zmienił się od ostatniej aktualizacji${savedAtLabel ? ` (${savedAtLabel})` : ''}. Odśwież po połączeniu z internetem.`
                : `Pokazujemy plan zapisany na telefonie${savedAtLabel ? ` (${savedAtLabel})` : ''}. Zmiany wyślesz po połączeniu z internetem.`
            }
          />
        ) : null}
        {viewState === 'error' ? (
          <ErrorState
            title={isVersionStale ? 'Plan może być nieaktualny' : 'Nie udało się odświeżyć planu'}
            description={
              isVersionStale
                ? `Plan na serwerze zmienił się, ale nie udało się go pobrać. Pokazujemy zapisaną kopię${savedAtLabel ? ` (${savedAtLabel})` : ''}.`
                : `Serwer nie odpowiada. Pokazujemy plan zapisany na telefonie${savedAtLabel ? ` (${savedAtLabel})` : ''}, więc może nie mieć najnowszych zmian.`
            }
            onRetry={() => void repo.retry()}
            retrying={repo.retrying}
          />
        ) : null}

        {showsPlan ? (
          <>
        <Pressable
          accessibilityRole="link"
          accessibilityLabel={proposalsCardAccessibilityLabel(pendingCount)}
          onPress={() => router.push('/lecturer/proposals')}
          style={[
            styles.proposals,
            hasPendingProposals
              ? { backgroundColor: theme.warningSoft }
              : [styles.proposalsEmpty, { backgroundColor: theme.surface, borderColor: theme.border }],
          ]}>
          <View
            style={[
              styles.proposalsCount,
              { backgroundColor: hasPendingProposals ? theme.warning : theme.backgroundElement },
            ]}>
            <Text
              style={[
                styles.proposalsCountText,
                { color: hasPendingProposals ? theme.onWarning : theme.textSecondary },
              ]}>
              {pendingCount}
            </Text>
          </View>
          <View style={styles.flex}>
            <Text style={[styles.proposalsTitle, { color: theme.text }]}>Propozycje zmiany sali</Text>
            <Text style={[styles.muted13, { color: theme.textSecondary }]}>{proposalsSubtitle}</Text>
          </View>
          <Icon name="right" size={20} color={theme.text} strokeWidth={2} />
        </Pressable>

        <View style={[styles.now, { backgroundColor: theme.surface, borderColor: theme.primary }]}>
          <View style={styles.nowTop}>
            <Text style={[styles.nowTime, { color: theme.primaryInk }]}>{LECTURER_NOW.time}</Text>
            <TypeBadge kind={LECTURER_NOW.kind} />
          </View>
          <View style={styles.gap2}>
            <Text style={[styles.nowTitle, { color: theme.text }]}>{LECTURER_NOW.title}</Text>
            <Text style={[styles.body14, { color: theme.textSecondary }]}>{LECTURER_NOW.details}</Text>
          </View>
          <Text style={[styles.nowStatus, { backgroundColor: theme.successSoft, color: theme.success }]}>
            {LECTURER_NOW.status}
          </Text>
          <View style={styles.nowActions}>
            <Pressable onPress={openChange} style={[styles.nowAction, { backgroundColor: theme.primary }]}>
              <Text style={[styles.action13, { color: theme.primaryText }]}>Zgłoś zmianę</Text>
            </Pressable>
            <Pressable
              onPress={() => router.push('/lecturer/message')}
              style={[styles.nowAction, { backgroundColor: theme.backgroundElement }]}>
              <Text style={[styles.action13, { color: theme.text }]}>Komunikat do grupy</Text>
            </Pressable>
          </View>
        </View>

        {LECTURER_LATER.map((item) => {
          const savedUrl = savedTeamsUrlFor(days, item);
          const isEditing = teamsEditor?.itemId === item.id;

          return (
            <ClassCard
              key={item.id}
              startTime={item.from}
              endTime={item.to}
              kind={item.kind}
              title={item.title}
              meta={item.description}>
              <View style={styles.laterActions}>
                <Pressable onPress={openChange} style={[styles.smallAction, { backgroundColor: theme.backgroundElement }]}>
                  <Text style={[styles.action13, { color: theme.text }]}>Zgłoś zmianę</Text>
                </Pressable>
                {item.teams ? (
                  <Pressable
                    onPress={() => setTeamsEditor((current) => toggleTeamsEditor(current, item.id, savedUrl))}
                    style={[
                      styles.smallAction,
                      styles.teamsButton,
                      { borderColor: savedUrl ? theme.success : theme.border },
                    ]}>
                    <Text style={[styles.action13, { color: theme.primaryInk }]}>
                      {teamsButtonLabel(savedUrl)}
                    </Text>
                  </Pressable>
                ) : null}
              </View>
              {item.teams && isEditing && teamsEditor ? (
                <View style={styles.teamsForm}>
                  <TextField
                    compact
                    label="Link do spotkania w Teams"
                    value={teamsEditor.draft}
                    onChangeText={(text) => setTeamsEditor((current) => updateTeamsDraft(current, text))}
                    error={teamsEditor.error ?? undefined}
                    placeholder="https://teams.microsoft.com/l/meetup-join/…"
                    keyboardType="url"
                    autoCapitalize="none"
                    autoCorrect={false}
                    returnKeyType="done"
                    onSubmitEditing={() => handleSaveTeams(item.studentClassId)}
                  />
                  <View style={styles.teamsFormActions}>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => handleSaveTeams(item.studentClassId)}
                      style={[styles.teamsAction, { backgroundColor: theme.primary }]}>
                      <Text style={[styles.action13, { color: theme.primaryText }]}>Zapisz link</Text>
                    </Pressable>
                    {canRemoveTeamsLink(savedUrl, item.studentClassId) ? (
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => handleRemoveTeams(item.studentClassId)}
                        style={[styles.teamsAction, { backgroundColor: theme.dangerSoft }]}>
                        <Text style={[styles.action13, { color: theme.danger }]}>Usuń link</Text>
                      </Pressable>
                    ) : null}
                  </View>
                </View>
              ) : null}
            </ClassCard>
          );
        })}
          </>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  flex: { flex: 1, gap: 2 },
  gap2: { gap: 2 },
  headerWrap: {
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    paddingTop: 8,
    paddingHorizontal: 20,
    paddingBottom: 12,
  },
  bell: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bellBadge: {
    position: 'absolute',
    top: -2,
    right: -2,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bellBadgeText: { fontSize: 11, ...font(800) },
  main: {
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    paddingTop: 4,
    paddingHorizontal: 20,
    paddingBottom: 20,
    gap: 12,
  },
  proposals: {
    borderRadius: 16,
    paddingVertical: 14,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  proposalsEmpty: {
    borderWidth: 1,
  },
  proposalsCount: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  proposalsCountText: { fontSize: 17, ...font(800) },
  proposalsTitle: { fontSize: 15, ...font(700) },
  muted13: { fontSize: 13, ...font(400) },
  body14: { fontSize: 14, ...font(400) },
  now: {
    borderRadius: 18,
    borderWidth: 2,
    padding: 14,
    gap: 10,
  },
  nowTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  nowTime: { fontSize: 12, letterSpacing: 0.72, ...font(800) },
  nowTitle: { fontSize: 18, ...font(800) },
  nowStatus: {
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    fontSize: 13,
    lineHeight: 18.2,
    overflow: 'hidden',
    ...font(600),
  },
  nowActions: { flexDirection: 'row', gap: 8 },
  nowAction: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  action13: { fontSize: 13, ...font(700) },
  laterActions: { flexDirection: 'row', gap: 8, flexWrap: 'wrap', marginTop: 2 },
  smallAction: {
    height: 34,
    paddingHorizontal: 12,
    borderRadius: 10,
    justifyContent: 'center',
  },
  teamsButton: { borderWidth: 1, borderStyle: 'dashed', backgroundColor: 'transparent' },
  teamsForm: { gap: 8, marginTop: 4 },
  teamsFormActions: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  teamsAction: {
    height: 36,
    paddingHorizontal: 14,
    borderRadius: 10,
    justifyContent: 'center',
  },
});
