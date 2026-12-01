import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BackHeader, Button, ErrorState, FormError, LoadingState, SegmentedControl, StatusBadge } from '@/components/ui';
import { font, MaxContentWidth, Radius, Spacing, Type } from '@/constants/theme';
import { changeLabel, pendingRequestsLabel } from '@/data/group-changes';
import { labCodes } from '@/data/groups';
import {
  decisionLabel,
  isOwnRequest,
  labMembers,
  moveTargets,
  occupancyLine,
  reasonText,
  requestTimeLabel,
  shownLab as pickShownLab,
} from '@/data/starosta-panel';
import { useStarostaPanel } from '@/hooks/use-starosta-panel';
import { useTheme } from '@/hooks/use-theme';
import type { GroupChangeRequest } from '@/services/group-changes';
import { useSession } from '@/state/session';

/** "Starosta · Prośby i przydział do grup" (StarostaGrupa.dc.html, SCRUM-72). */
export default function StarostaPanelScreen() {
  const theme = useTheme();
  const { user } = useSession();
  const panel = useStarostaPanel();
  const [pickedLab, setPickedLab] = useState<string | null>(null);
  const [openMemberId, setOpenMemberId] = useState<string | null>(null);

  const codes = panel.deanGroup ? labCodes(panel.deanGroup) : [];
  const shownLab = pickShownLab(pickedLab, codes, user?.groups?.lab);
  const backToGroup = () => (router.canGoBack() ? router.back() : router.replace('/student/group'));

  const renderRequest = (request: GroupChangeRequest) => {
    const waiting = request.status === 'pending';
    const own = isOwnRequest(request, panel.starostaId);
    const occupancy = occupancyLine(request, panel.seats);
    const busy = panel.busyId !== null;
    const error = panel.errors[request.id];
    return (
      <View
        key={request.id}
        style={[styles.card, { backgroundColor: theme.surface, borderColor: waiting ? theme.primary : theme.border }]}>
        <View style={styles.cardTop}>
          <Text style={[styles.person, { color: theme.text }]}>{request.studentName}</Text>
          <Text style={[styles.time, { color: theme.textSecondary }]}>
            {panel.loadedAt ? requestTimeLabel(request.createdAt, panel.loadedAt) : ''}
          </Text>
        </View>
        <Text style={[styles.change, { color: theme.text }]}>{changeLabel(request)}</Text>
        {occupancy.text ? (
          <Text style={[styles.small, { color: occupancy.full ? theme.danger : theme.textSecondary }]}>
            {occupancy.text}
          </Text>
        ) : null}
        <Text style={[styles.small, styles.reason, { color: theme.textSecondary }]}>{reasonText(request.reason)}</Text>
        {waiting && own ? (
          <Text style={[styles.small, { color: theme.textSecondary }]}>Nie możesz rozpatrzyć własnej prośby.</Text>
        ) : null}
        {waiting && !own ? (
          <View style={styles.decisions}>
            <Pressable
              accessibilityRole="button"
              disabled={busy}
              onPress={() => void panel.decide(request.id, 'approve')}
              style={({ pressed }) => [
                styles.decision,
                { backgroundColor: theme.primary },
                (pressed || busy) && styles.dimmed,
              ]}>
              <Text style={[styles.decisionText, { color: theme.primaryText }]}>Zatwierdź</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              disabled={busy}
              onPress={() => void panel.decide(request.id, 'reject')}
              style={({ pressed }) => [
                styles.decision,
                styles.outlined,
                { backgroundColor: theme.surface, borderColor: theme.border },
                (pressed || busy) && styles.dimmed,
              ]}>
              <Text style={[styles.decisionText, { color: theme.text }]}>Odrzuć</Text>
            </Pressable>
          </View>
        ) : null}
        {request.status === 'accepted' || request.status === 'rejected' ? (
          <View style={styles.badge}>
            <StatusBadge
              label={decisionLabel(request.status)}
              tone={request.status === 'accepted' ? 'success' : 'danger'}
            />
          </View>
        ) : null}
        {error ? <FormError message={error} /> : null}
      </View>
    );
  };

  const members = labMembers(panel.members, shownLab);
  const targets = moveTargets(codes, shownLab, panel.seats);

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.background }]} edges={['top']}>
      <View style={styles.headerWrap}>
        <BackHeader
          title={`Panel starosty · ${panel.deanGroup}`}
          subtitle={`${panel.starostaName} · rolę nadał administrator`}
          backLabel="Wróć do mojej grupy"
          onBack={backToGroup}
        />
      </View>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.container}>
          {panel.status === 'loading' ? <LoadingState variant="cards" count={2} /> : null}
          {panel.status === 'error' ? (
            <ErrorState title="Nie udało się wczytać panelu starosty" onRetry={panel.reload} />
          ) : null}
          {panel.status === 'not-starosta' ? (
            <View style={styles.section}>
              <Text style={[styles.small, { color: theme.textSecondary }]}>
                Panel jest dostępny tylko dla starosty grupy.
              </Text>
              <Button label="Wróć do mojej grupy" variant="secondary" onPress={backToGroup} />
            </View>
          ) : null}

          {panel.status === 'ready' ? (
            <>
              <View style={styles.tiles}>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => router.push('/starosta/room')}
                  style={({ pressed }) => [styles.tile, { backgroundColor: theme.primary }, pressed && styles.dimmed]}>
                  <Text style={[styles.tileTitle, { color: theme.primaryText }]}>Zaproponuj salę</Text>
                  <Text style={[styles.tileHint, styles.tileHintOnPrimary, { color: theme.primaryText }]}>
                    decyduje prowadzący
                  </Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => router.push('/starosta/message')}
                  style={({ pressed }) => [
                    styles.tile,
                    styles.outlined,
                    { backgroundColor: theme.surface, borderColor: theme.border },
                    pressed && styles.dimmed,
                  ]}>
                  <Text style={[styles.tileTitle, { color: theme.text }]}>Komunikat</Text>
                  <Text style={[styles.tileHint, { color: theme.textSecondary }]}>
                    do {panel.deanGroup} lub podgrupy
                  </Text>
                </Pressable>
              </View>

              <View style={styles.section}>
                <Text style={[styles.heading, { color: theme.textSecondary }]}>
                  PROŚBY O ZMIANĘ GRUPY · {panel.pending}
                </Text>
                {panel.requests.length === 0 ? (
                  <Text style={[styles.small, { color: theme.textSecondary }]}>{pendingRequestsLabel(0)}</Text>
                ) : (
                  panel.requests.map(renderRequest)
                )}
              </View>

              <View style={styles.section}>
                <Text style={[styles.heading, { color: theme.textSecondary }]}>PRZYDZIAŁ DO PODGRUP LAB</Text>
                <SegmentedControl
                  options={codes.map((code) => ({ value: code, label: `${code} · ${panel.seats[code]?.size ?? 0}` }))}
                  value={shownLab}
                  onChange={(code) => {
                    setPickedLab(code);
                    setOpenMemberId(null);
                  }}
                />
                <View style={[styles.list, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                  {members.length === 0 ? (
                    <Text style={[styles.small, styles.listEmpty, { color: theme.textSecondary }]}>
                      Brak osób z listy w tej podgrupie.
                    </Text>
                  ) : null}
                  {members.map((member, index) => {
                    const isMe = member.id === panel.starostaId;
                    const open = openMemberId === member.id;
                    const error = panel.errors[member.id];
                    return (
                      <View
                        key={member.id}
                        style={[styles.member, index > 0 && { borderTopWidth: 1, borderTopColor: theme.border }]}>
                        <View style={styles.memberRow}>
                          <Text style={[styles.memberName, { color: theme.text }]}>
                            {isMe ? `${member.name} · Ty` : member.name}
                          </Text>
                          {isMe ? null : (
                            <Pressable
                              accessibilityRole="button"
                              accessibilityLabel={`Przenieś: ${member.name}`}
                              accessibilityState={{ expanded: open }}
                              onPress={() => setOpenMemberId(open ? null : member.id)}
                              style={({ pressed }) => [
                                styles.moveButton,
                                { backgroundColor: theme.surface, borderColor: theme.border },
                                pressed && styles.dimmed,
                              ]}>
                              <Text style={[styles.moveText, { color: theme.primaryInk }]}>Przenieś</Text>
                            </Pressable>
                          )}
                        </View>
                        {open ? (
                          <View style={styles.targets}>
                            {targets.map((target) => (
                              <Pressable
                                key={target.code}
                                accessibilityRole="button"
                                accessibilityState={{ disabled: target.full || panel.busyId !== null }}
                                disabled={target.full || panel.busyId !== null}
                                onPress={async () => {
                                  await panel.move(member.id, target.code);
                                  setOpenMemberId(null);
                                }}
                                style={({ pressed }) => [
                                  styles.target,
                                  { backgroundColor: theme.primarySoft },
                                  (pressed || target.full) && styles.dimmed,
                                ]}>
                                <Text style={[styles.moveText, { color: theme.primaryInk }]}>
                                  {target.full ? `do ${target.code} · brak miejsc` : `do ${target.code}`}
                                </Text>
                              </Pressable>
                            ))}
                          </View>
                        ) : null}
                        {error ? <FormError message={error} /> : null}
                      </View>
                    );
                  })}
                </View>
                <Text style={[styles.small, styles.reason, { color: theme.textSecondary }]}>
                  Podgrupy przypisał parser z planu PK. Przeniesiony student od razu widzi nowy plan i dostaje
                  powiadomienie.
                </Text>
              </View>
            </>
          ) : null}
        </View>
      </ScrollView>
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
    paddingHorizontal: Spacing.md,
    paddingTop: Spacing.two,
    paddingBottom: Spacing.two,
  },
  content: {
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.two,
    paddingBottom: Spacing.four,
  },
  container: {
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    gap: Spacing.xl,
  },
  tiles: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  tile: {
    flex: 1,
    minHeight: 64,
    borderRadius: Radius.lg,
    paddingVertical: Spacing.sm + Spacing.half,
    paddingHorizontal: Spacing.md,
    justifyContent: 'center',
    gap: Spacing.half,
  },
  tileTitle: {
    fontSize: 14,
    ...font(800),
  },
  tileHint: {
    ...Type.caption,
    ...font(400),
  },
  tileHintOnPrimary: {
    opacity: 0.86,
  },
  outlined: {
    borderWidth: 1,
  },
  section: {
    gap: Spacing.two,
  },
  heading: {
    fontSize: 13,
    letterSpacing: 0.52,
    ...font(700),
  },
  card: {
    borderRadius: Radius.xl,
    borderWidth: 1,
    padding: Spacing.md + Spacing.half,
    gap: Spacing.two,
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  person: {
    flexShrink: 1,
    fontSize: 15,
    ...font(800),
  },
  time: {
    flexShrink: 0,
    ...Type.caption,
    ...font(400),
  },
  change: {
    fontSize: 14,
    ...font(600),
  },
  small: {
    fontSize: 13,
    ...font(400),
  },
  reason: {
    lineHeight: 18.85,
  },
  decisions: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  decision: {
    flex: 1,
    minHeight: 42,
    paddingVertical: Spacing.two,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  decisionText: {
    fontSize: 14,
    ...font(700),
  },
  badge: {
    alignSelf: 'flex-start',
  },
  dimmed: {
    opacity: 0.6,
  },
  list: {
    borderRadius: Radius.xl,
    borderWidth: 1,
    overflow: 'hidden',
  },
  listEmpty: {
    padding: Spacing.md + Spacing.half,
  },
  member: {
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.md + Spacing.half,
    gap: Spacing.two,
  },
  memberRow: {
    minHeight: 40,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  memberName: {
    flexShrink: 1,
    fontSize: 15,
    ...font(600),
  },
  moveButton: {
    minHeight: 34,
    paddingVertical: Spacing.one,
    paddingHorizontal: Spacing.md,
    borderRadius: Radius.md,
    borderWidth: 1,
    justifyContent: 'center',
  },
  moveText: {
    fontSize: 13,
    ...font(700),
  },
  targets: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.one + Spacing.half,
    paddingBottom: Spacing.one,
  },
  target: {
    minHeight: 34,
    paddingVertical: Spacing.one,
    paddingHorizontal: Spacing.md,
    borderRadius: Radius.pill,
    justifyContent: 'center',
  },
});
