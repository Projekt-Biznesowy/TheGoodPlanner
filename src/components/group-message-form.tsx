import { type ComponentRef, useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Icon } from '@/components/icon';
import {
  Button,
  ErrorState,
  FilterChip,
  LoadingState,
  OfflineBanner,
  TextField,
} from '@/components/ui';
import { font, MaxContentWidth, Radius } from '@/constants/theme';
import {
  GROUP_MESSAGE_COPY,
  type GroupMessageVariant,
  resolveGroupMessageFormState,
  senderIdentityLabel,
  sendMessageErrorDescription,
  toggleRecipient,
} from '@/data/group-message-form';
import { useNetworkStatus } from '@/hooks/use-network-status';
import { useTheme } from '@/hooks/use-theme';
import {
  type GroupMessageRecipient,
  type GroupMessageSendError,
  groupMessagesService,
} from '@/services/group-messages';
import { useNotifications } from '@/state/notifications';
import { useSession } from '@/state/session';

export interface GroupMessageFormProps {
  variant: GroupMessageVariant;
  /** Lecturer shortcut to "Zgłoś zmianę" from the info note. */
  onOpenChangeNotice?: () => void;
}

/** Shared group message form for the lecturer (SCRUM-69) and the starosta (SCRUM-74). */
export function GroupMessageForm({ variant, onOpenChangeNotice }: GroupMessageFormProps) {
  const theme = useTheme();
  const { user } = useSession();
  const { isOffline } = useNetworkStatus();
  const { reload: reloadNotifications } = useNotifications();
  const userId = user?.id ?? null;
  const userRole = user?.role ?? null;
  const userName = user?.name;
  const userGroups = user?.groups;

  const [recipients, setRecipients] = useState<GroupMessageRecipient[]>([]);
  const [loadingRecipients, setLoadingRecipients] = useState(true);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [body, setBody] = useState('');
  const [sending, setSending] = useState(false);
  const [submitError, setSubmitError] = useState<GroupMessageSendError | null>(null);
  const [sentCount, setSentCount] = useState<number | null>(null);

  const mountedRef = useRef(true);
  const sendingRef = useRef(false);
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (!userId || !userRole) {
      return;
    }
    let active = true;
    groupMessagesService
      .listRecipients({ id: userId, role: userRole, name: userName, groups: userGroups })
      .then((result) => {
        if (!active) {
          return;
        }
        if (result.ok) {
          setRecipients(result.recipients);
          setSelectedIds((prev) =>
            prev.length > 0 ? prev : result.recipients[0] ? [result.recipients[0].id] : [],
          );
        }
        setLoadingRecipients(false);
      })
      .catch(() => {
        if (active) {
          setLoadingRecipients(false);
        }
      });

    return () => {
      active = false;
    };
  }, [userId, userRole, userName, userGroups]);

  const viewState = resolveGroupMessageFormState({
    recipients,
    selectedIds,
    body,
    isOffline,
    sending,
    submitError,
  });

  const handleSend = () => {
    if (!userId || !userRole || !viewState.canSubmit || sendingRef.current) {
      return;
    }
    sendingRef.current = true;
    setSending(true);

    void (async () => {
      try {
        const result = await groupMessagesService.send(
          { id: userId, role: userRole, name: userName, groups: userGroups },
          { recipientIds: selectedIds, body },
        );
        if (!mountedRef.current) {
          return;
        }
        if (result.ok) {
          setSubmitError(null);
          setSentCount(result.message.recipientCount);
          reloadNotifications();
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
        sendingRef.current = false;
        if (mountedRef.current) {
          setSending(false);
        }
      }
    })();
  };

  if (loadingRecipients) {
    return (
      <ScrollView contentContainerStyle={styles.main}>
        <LoadingState variant="cards" label="Ładowanie odbiorców…" count={2} />
      </ScrollView>
    );
  }

  if (sentCount !== null) {
    return (
      <View style={styles.doneMain}>
        <View accessibilityRole="summary" style={[styles.doneBox, { backgroundColor: theme.successSoft }]}>
          <Icon name="check" size={32} color={theme.success} strokeWidth={2} />
          <Text style={[styles.doneTitle, { color: theme.success }]}>{GROUP_MESSAGE_COPY.sentTitle}</Text>
          <Text style={[styles.doneText, { color: theme.text }]}>
            Wysłano do {viewState.headerCountLabel}.
          </Text>
          <Text style={[styles.doneText, { color: theme.textSecondary }]}>
            {GROUP_MESSAGE_COPY.sentNote}
          </Text>
        </View>
        <Button
          label="Wyślij kolejny komunikat"
          variant="secondary"
          height={48}
          fontSize={15}
          onPress={() => {
            setBody('');
            setSubmitError(null);
            setSentCount(null);
          }}
        />
      </View>
    );
  }

  return (
    <View style={styles.wrapper}>
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={styles.main}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}>
        {viewState.banner === 'offline' ? (
          <OfflineBanner
            title={GROUP_MESSAGE_COPY.offlineTitle}
            message={GROUP_MESSAGE_COPY.offlineMessage}
          />
        ) : null}

        {viewState.banner === 'error' ? (
          <ErrorState
            variant="banner"
            title={GROUP_MESSAGE_COPY.errorTitle}
            description={sendMessageErrorDescription(submitError)}
            retryLabel={GROUP_MESSAGE_COPY.retryLabel}
            onRetry={handleSend}
            retrying={viewState.errorRetrying}
          />
        ) : null}

        <View style={[styles.identityBox, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <Text style={[styles.identityText, { color: theme.text }]}>
            {senderIdentityLabel(user, variant)}
          </Text>
        </View>

        <View style={styles.section}>
          <Text style={[styles.label, { color: theme.textSecondary }]}>
            Do kogo · {viewState.headerCountLabel}
          </Text>
          <View style={styles.chips}>
            {recipients.map((recipient) => (
              <FilterChip
                key={recipient.id}
                label={`${recipient.label} (${recipient.memberCount})`}
                selected={selectedIds.includes(recipient.id)}
                onPress={() => setSelectedIds((current) => toggleRecipient(current, recipient.id))}
              />
            ))}
          </View>
        </View>

        <TextField
          label="Treść"
          placeholder={GROUP_MESSAGE_COPY.bodyPlaceholder}
          value={body}
          onChangeText={setBody}
          multiline
          numberOfLines={4}
        />

        <View style={[styles.noteBox, { backgroundColor: theme.primarySoft }]}>
          <Icon name="info" size={18} color={theme.primaryInk} />
          <View style={styles.noteContent}>
            <Text style={[styles.noteText, { color: theme.primaryInk }]}>
              {variant === 'lecturer' ? GROUP_MESSAGE_COPY.lecturerNote : GROUP_MESSAGE_COPY.starostaNote}
            </Text>
            {variant === 'lecturer' && onOpenChangeNotice ? (
              <Pressable accessibilityRole="link" onPress={onOpenChangeNotice} style={styles.noteLink}>
                <Text style={[styles.noteLinkText, { color: theme.primary }]}>
                  Przejdź do „{GROUP_MESSAGE_COPY.lecturerChangeLinkLabel}” →
                </Text>
              </Pressable>
            ) : null}
          </View>
        </View>
      </ScrollView>

      <View style={[styles.footer, { borderTopColor: theme.border }]}>
        <View style={styles.shellWidth}>
          <Button
            label={viewState.buttonLabel}
            icon="send"
            disabled={viewState.buttonDisabled}
            loading={viewState.buttonLoading}
            onPress={handleSend}
          />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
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
    paddingTop: 4,
    paddingHorizontal: 20,
    paddingBottom: 20,
    gap: 16,
  },
  identityBox: {
    borderRadius: Radius.lg,
    borderWidth: 1,
    paddingVertical: 10,
    paddingHorizontal: 14,
  },
  identityText: {
    fontSize: 14,
    ...font(600),
  },
  section: {
    gap: 8,
  },
  label: {
    fontSize: 13,
    ...font(700),
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  noteBox: {
    borderRadius: Radius.lg,
    paddingVertical: 12,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  noteContent: {
    flex: 1,
    gap: 6,
  },
  noteText: {
    fontSize: 13,
    lineHeight: 18.85,
    ...font(600),
  },
  noteLink: {
    alignSelf: 'flex-start',
    paddingVertical: 2,
  },
  noteLinkText: {
    fontSize: 13,
    ...font(700),
  },
  footer: {
    paddingTop: 12,
    paddingHorizontal: 20,
    paddingBottom: 12,
    borderTopWidth: 1,
  },
  doneMain: {
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    paddingVertical: 24,
    paddingHorizontal: 20,
    gap: 16,
  },
  doneBox: {
    borderRadius: Radius.xxl,
    padding: 18,
    gap: 8,
  },
  doneTitle: {
    fontSize: 18,
    ...font(800),
  },
  doneText: {
    fontSize: 14,
    lineHeight: 20.3,
    ...font(400),
  },
});
