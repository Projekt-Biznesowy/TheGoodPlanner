import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { GroupChangeForm } from '@/components/group-change-form';
import { PendingRequestCard, RequestHistory } from '@/components/group-requests';
import { Icon } from '@/components/icon';
import { ErrorState, LoadingState, ScreenHeader } from '@/components/ui';
import { font, MaxContentWidth, Type } from '@/constants/theme';
import { groupDescription, groupScreenEyebrow, groupsNote, pendingRequestsLabel } from '@/data/group-changes';
import { SEMESTER_LABEL } from '@/data/mock-group-changes';
import { useMyGroup } from '@/hooks/use-my-group';
import { useTheme } from '@/hooks/use-theme';
import { useSession } from '@/state/session';

function Section({ title, children }: { title: string; children: ReactNode }) {
  const theme = useTheme();
  return (
    <View style={styles.section}>
      <Text accessibilityRole="header" style={[styles.sectionTitle, { color: theme.textSecondary }]}>
        {title}
      </Text>
      {children}
    </View>
  );
}

/** Student · Moja grupa i zmiana grupy (StudentGrupy.dc.html); the starosta sees the same screen with the panel card. */
export default function GroupScreen() {
  const theme = useTheme();
  const { user, role } = useSession();
  const { status, data, pending, history, waitingCount, sending, cancelling, cancelError, send, cancel, reload } =
    useMyGroup();

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.background }]} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <ScreenHeader eyebrow={groupScreenEyebrow(user?.field ?? null, SEMESTER_LABEL)} title="Moja grupa" />

        {status === 'loading' ? <LoadingState variant="cards" label="Wczytujemy Twoje grupy…" count={3} /> : null}

        {status === 'error' ? (
          <ErrorState variant="screen" title="Nie udało się wczytać grup" onRetry={reload} />
        ) : null}

        {status === 'no-groups' ? (
          <ErrorState
            variant="screen"
            title="Nie masz jeszcze wybranych grup"
            description="Grupy wybierasz przy pierwszym logowaniu."
          />
        ) : null}

        {status === 'ready' && data ? (
          <>
            {role === 'starosta' ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => router.push('/starosta')}
                style={({ pressed }) => [
                  styles.panelCard,
                  { backgroundColor: theme.primarySoft, borderColor: theme.primary },
                  pressed && styles.pressed,
                ]}>
                <View style={styles.panelTexts}>
                  <Text style={[styles.panelTitle, { color: theme.primaryInk }]}>
                    Panel starosty {data.choice.deanGroup}
                  </Text>
                  <Text style={[Type.small, { color: theme.text }]}>{pendingRequestsLabel(waitingCount ?? 0)}</Text>
                </View>
                <Icon name="right" size={20} color={theme.primaryInk} />
              </Pressable>
            ) : null}

            <Section title="TWOJE GRUPY">
              <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                {data.groups.map((group, index) => (
                  <View
                    key={`${group.kind}-${group.code}`}
                    style={[styles.groupRow, index > 0 && { borderTopWidth: 1, borderTopColor: theme.border }]}>
                    <View style={[styles.codeCircle, { backgroundColor: theme.primarySoft }]}>
                      <Text style={[styles.codeText, { color: theme.primaryInk }]}>{group.code}</Text>
                    </View>
                    <View style={styles.groupTexts}>
                      <Text style={[styles.groupName, { color: theme.text }]}>{group.name}</Text>
                      <Text style={[Type.small, { color: theme.textSecondary }]}>{groupDescription(group)}</Text>
                    </View>
                  </View>
                ))}
              </View>
              <Text style={[Type.small, { color: theme.textSecondary }]}>{groupsNote(data.starostaName)}</Text>
            </Section>

            <Section title="ZMIANA GRUPY">
              {pending ? (
                <PendingRequestCard
                  request={pending}
                  onCancel={() => void cancel(pending.id)}
                  cancelling={cancelling}
                  error={cancelError}
                />
              ) : (
                <GroupChangeForm
                  choice={data.choice}
                  options={data.options}
                  hasStarosta={data.starostaName !== null}
                  sending={sending}
                  onSend={send}
                />
              )}
              <RequestHistory requests={history} />
            </Section>
          </>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  content: {
    alignSelf: 'center',
    width: '100%',
    maxWidth: MaxContentWidth,
    paddingHorizontal: 20,
    paddingBottom: 24,
    gap: 18,
  },
  section: {
    gap: 8,
  },
  sectionTitle: {
    fontSize: 13,
    letterSpacing: 0.52,
    ...font(700),
  },
  card: {
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
  },
  panelCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  pressed: {
    opacity: 0.85,
  },
  panelTexts: {
    flex: 1,
    gap: 2,
  },
  panelTitle: {
    fontSize: 16,
    ...font(700),
  },
  groupRow: {
    minHeight: 64,
    paddingVertical: 10,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  codeCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  codeText: {
    fontSize: 14,
    ...font(800),
  },
  groupTexts: {
    flex: 1,
    gap: 2,
  },
  groupName: {
    fontSize: 15,
    ...font(700),
  },
});
