import { router } from 'expo-router';
import { type ComponentRef, useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Icon } from '@/components/icon';
import {
  BackHeader,
  Button,
  EmptyState,
  ErrorState,
  LoadingState,
  OfflineBanner,
  SegmentedControl,
  SelectField,
  StatusBadge,
  TextField,
  TypeBadge,
} from '@/components/ui';
import { font, MaxContentWidth, Radius } from '@/constants/theme';
import { formatNotificationTime } from '@/data/notifications';
import {
  formatRoomTransition,
  proposalScopeLabel,
  proposalStatusMeta,
} from '@/data/room-proposals';
import {
  buildCreateRoomProposalInput,
  classesForStarostaGroup,
  resolveStarostaRoomFormState,
  STAROSTA_ROOM_COPY,
  starostaRoomErrorDescription,
  type StarostaRoomValidationErrors,
  validateStarostaRoomForm,
} from '@/data/starosta-room-form';
import { useNetworkStatus } from '@/hooks/use-network-status';
import { useTheme } from '@/hooks/use-theme';
import type { RoomProposalCreateError, RoomProposalScope } from '@/services/room-proposals';
import { useRoomProposals } from '@/state/room-proposals';
import { useSession } from '@/state/session';

/** Starosta room proposal screen (Figma "Starosta · Propozycja zmiany sali", SCRUM-73). */
export default function StarostaRoomProposalScreen() {
  const theme = useTheme();
  const { user } = useSession();
  const { isOffline } = useNetworkStatus();
  const { items, status, create, reload } = useRoomProposals();
  const deanGroup = user?.groups?.deanGroup ?? 'GL1';
  const groupClasses = classesForStarostaGroup(deanGroup);

  const [classId, setClassId] = useState(groupClasses[0]?.id ?? '');
  const [scope, setScope] = useState<RoomProposalScope>('occurrence');
  const [proposedRoom, setProposedRoom] = useState('');
  const [reason, setReason] = useState('');
  const [errors, setErrors] = useState<StarostaRoomValidationErrors>({});
  const [saving, setSaving] = useState(false);
  const [submitError, setSubmitError] = useState<RoomProposalCreateError | null>(null);
  const [sentNotice, setSentNotice] = useState(false);
  const [now] = useState(() => new Date());

  const mountedRef = useRef(true);
  const submittingRef = useRef(false);
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const selectedClass = groupClasses.find((cls) => cls.id === classId) ?? groupClasses[0] ?? null;
  const viewState = resolveStarostaRoomFormState({
    isOffline,
    saving,
    hasClasses: selectedClass !== null,
    submitError,
  });

  const backToStarosta = () => (router.canGoBack() ? router.back() : router.replace('/starosta'));

  const submit = () => {
    if (!selectedClass || !viewState.canSubmit || submittingRef.current) {
      return;
    }

    const validation = validateStarostaRoomForm({
      proposedRoom,
      reason,
      currentRoom: selectedClass.currentRoom,
    });
    if (validation.proposedRoom || validation.reason) {
      setErrors(validation);
      return;
    }

    setErrors({});
    submittingRef.current = true;
    setSaving(true);

    const payload = buildCreateRoomProposalInput(selectedClass, {
      scope,
      proposedRoom,
      reason,
    });

    void (async () => {
      try {
        const result = await create(payload);
        if (!mountedRef.current) {
          return;
        }
        if (result.ok) {
          setSubmitError(null);
          setSentNotice(true);
          setProposedRoom('');
          setReason('');
          scrollRef.current?.scrollTo({ y: 0, animated: true });
        } else {
          setSubmitError(result.error);
          scrollRef.current?.scrollTo({ y: 0, animated: true });
        }
      } catch {
        if (!mountedRef.current) {
          return;
        }
        setSubmitError('unavailable');
        scrollRef.current?.scrollTo({ y: 0, animated: true });
      } finally {
        submittingRef.current = false;
        if (mountedRef.current) {
          setSaving(false);
        }
      }
    })();
  };

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.background }]} edges={['top', 'bottom']}>
      <View style={styles.shellWidth}>
        <BackHeader
          title="Propozycja zmiany sali"
          subtitle={`Starosta ${deanGroup}`}
          backLabel={STAROSTA_ROOM_COPY.backLabel}
          onBack={backToStarosta}
        />
      </View>

      <ScrollView
        ref={scrollRef}
        contentContainerStyle={styles.main}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}>
        {viewState.banner === 'offline' ? (
          <OfflineBanner
            title={STAROSTA_ROOM_COPY.offlineTitle}
            message={STAROSTA_ROOM_COPY.offlineMessage}
          />
        ) : null}

        {viewState.banner === 'error' ? (
          <ErrorState
            variant="banner"
            title={STAROSTA_ROOM_COPY.errorTitle}
            description={starostaRoomErrorDescription(submitError)}
            retryLabel={STAROSTA_ROOM_COPY.retryLabel}
            onRetry={submit}
            retrying={viewState.errorRetrying}
          />
        ) : null}

        {sentNotice ? (
          <View accessibilityRole="summary" style={[styles.sentBox, { backgroundColor: theme.successSoft }]}>
            <View style={styles.sentHead}>
              <Icon name="check" size={20} color={theme.success} strokeWidth={2} />
              <Text style={[styles.sentTitle, { color: theme.success }]}>{STAROSTA_ROOM_COPY.sentTitle}</Text>
            </View>
            <Text style={[styles.sentBody, { color: theme.text }]}>{STAROSTA_ROOM_COPY.afterSendNote}</Text>
          </View>
        ) : null}

        {selectedClass ? (
          <View style={styles.formSection}>
            <SelectField
              label="Zajęcia Twojej grupy"
              value={selectedClass.id}
              options={groupClasses.map((cls) => ({ value: cls.id, label: cls.selectLabel }))}
              onChange={(nextId) => {
                setClassId(nextId);
                setErrors({});
              }}
            />

            <SegmentedControl
              label="Zakres"
              options={[
                { value: 'occurrence', label: 'Tylko ten termin' },
                { value: 'series', label: 'Cała seria' },
              ]}
              value={scope}
              onChange={setScope}
            />

            <TextField
              label="Proponowana sala"
              placeholder="Np. 3.12"
              value={proposedRoom}
              onChangeText={(text) => {
                setProposedRoom(text);
                if (errors.proposedRoom) {
                  setErrors((prev) => ({ ...prev, proposedRoom: undefined }));
                }
              }}
              error={errors.proposedRoom}
            />

            <TextField
              label="Powód propozycji"
              placeholder="Np. W obecnej sali część stanowisk jest niesprawna."
              value={reason}
              onChangeText={(text) => {
                setReason(text);
                if (errors.reason) {
                  setErrors((prev) => ({ ...prev, reason: undefined }));
                }
              }}
              error={errors.reason}
              multiline
              numberOfLines={3}
            />

            <Button
              label={viewState.buttonLabel}
              disabled={viewState.buttonDisabled}
              loading={viewState.buttonLoading}
              onPress={submit}
            />

            <Button
              label={STAROSTA_ROOM_COPY.backLabel}
              variant="secondary"
              height={46}
              fontSize={14}
              onPress={backToStarosta}
            />
          </View>
        ) : (
          <EmptyState
            icon="cal"
            tone="neutral"
            title="Brak zajęć grupy"
            description="Nie znaleziono zajęć przypisanych do Twojej grupy."
            actionLabel={STAROSTA_ROOM_COPY.backLabel}
            onAction={backToStarosta}
          />
        )}

        <View style={styles.historySection}>
          <Text accessibilityRole="header" style={[styles.sectionTitle, { color: theme.textSecondary }]}>
            WCZEŚNIEJSZE PROPOZYCJE
          </Text>
          {status === 'loading' ? (
            <LoadingState variant="cards" label="Ładowanie wcześniejszych propozycji…" count={2} />
          ) : status === 'error' ? (
            <ErrorState
              variant="banner"
              title="Nie udało się pobrać historii propozycji"
              description="Sprawdź połączenie z internetem i spróbuj ponownie."
              onRetry={reload}
            />
          ) : items.length === 0 ? (
            <View style={[styles.emptyHistory, { backgroundColor: theme.surface, borderColor: theme.border }]}>
              <Text style={[styles.emptyHistoryText, { color: theme.textSecondary }]}>
                Nie wysłano jeszcze propozycji zmiany sali dla grupy {deanGroup}.
              </Text>
            </View>
          ) : (
            items.map((proposal) => {
              const meta = proposalStatusMeta(proposal.status, 'starosta');
              return (
                <View
                  key={proposal.id}
                  style={[styles.historyCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                  <View style={styles.historyTop}>
                    <StatusBadge label={meta.label} tone={meta.tone} />
                    <Text style={[styles.timestamp, { color: theme.textSecondary }]}>
                      {formatNotificationTime(proposal.createdAt, now)}
                    </Text>
                  </View>
                  <View style={styles.classRow}>
                    <TypeBadge kind={proposal.classKind} />
                    <Text style={[styles.classTitle, { color: theme.text }]}>
                      {proposal.classTitle} · {formatRoomTransition(proposal)}
                    </Text>
                  </View>
                  <Text style={[styles.dateText, { color: theme.textSecondary }]}>
                    {proposal.dateLabel} · {proposalScopeLabel(proposal.scope)}
                  </Text>
                  <Text style={[styles.reasonText, { color: theme.text }]}>{proposal.reason}</Text>
                </View>
              );
            })
          )}
        </View>
      </ScrollView>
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
  main: {
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    paddingTop: 8,
    paddingHorizontal: 20,
    paddingBottom: 28,
    gap: 16,
  },
  formSection: {
    gap: 14,
  },
  sentBox: {
    borderRadius: Radius.xl,
    padding: 14,
    gap: 6,
  },
  sentHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sentTitle: {
    fontSize: 15,
    ...font(800),
  },
  sentBody: {
    fontSize: 13,
    lineHeight: 18.85,
    ...font(400),
  },
  historySection: {
    gap: 10,
    marginTop: 4,
  },
  sectionTitle: {
    fontSize: 12,
    letterSpacing: 0.6,
    ...font(700),
  },
  emptyHistory: {
    borderRadius: Radius.xl,
    borderWidth: 1,
    padding: 14,
  },
  emptyHistoryText: {
    fontSize: 13,
    lineHeight: 18.85,
    ...font(400),
  },
  historyCard: {
    borderRadius: Radius.xl,
    borderWidth: 1,
    padding: 14,
    gap: 8,
  },
  historyTop: {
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
    fontSize: 15,
    flexShrink: 1,
    ...font(700),
  },
  dateText: {
    fontSize: 12,
    ...font(500),
  },
  reasonText: {
    fontSize: 13,
    lineHeight: 18.85,
    ...font(400),
  },
});
