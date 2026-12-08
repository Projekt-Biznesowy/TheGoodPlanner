import { router } from 'expo-router';
import { type ReactNode, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { ExportSheet } from '@/components/export-sheet';
import { Icon } from '@/components/icon';
import { Button, FormError, SegmentedControl, ToggleSwitch } from '@/components/ui';
import { font, MaxContentWidth, Type } from '@/constants/theme';
import { REMINDER_LEAD_OPTIONS } from '@/data/preferences';
import { initialsOf, profileDescription, type SettingsVariant, showsReminderLead } from '@/data/settings';
import { useRequest } from '@/hooks/use-request';
import { useTheme } from '@/hooks/use-theme';
import { accountService } from '@/services/account';
import { usePlanPersonalization } from '@/state/plan-personalization';
import { usePlanRepository } from '@/state/plan-repository';
import { usePreferences } from '@/state/preferences';
import { useSession } from '@/state/session';
import { type ThemePreference, useThemePreference } from '@/state/theme-preference';

const THEME_OPTIONS: readonly { value: ThemePreference; label: string }[] = [
  { value: 'light', label: 'Jasny' },
  { value: 'dark', label: 'Ciemny' },
  { value: 'system', label: 'Systemowy' },
];

const DELETE_TEXT =
  'Usuniemy konto, wybór grup, zakładki, ukryte zajęcia i ustawienia. Plan zapisany na telefonie też zniknie. Tego nie da się cofnąć.';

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

/** Settings screen from StudentKonto.dc.html, shared by every role; the role variant decides the rows. */
export function SettingsScreen({ variant }: { variant: SettingsVariant }) {
  const theme = useTheme();
  const { user, signOut } = useSession();
  const { preference, setPreference } = useThemePreference();
  const { preferences, setNotification, setReminderLead, resetPreferences } = usePreferences();
  const { clearForCurrentUser } = usePlanPersonalization();
  const { clearCurrentUserCache } = usePlanRepository();
  const [exportOpen, setExportOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const deletion = useRequest();

  const card = { backgroundColor: theme.surface, borderColor: theme.border };
  const divider = { borderTopWidth: 1, borderTopColor: theme.border };

  const confirmDelete = () =>
    deletion.run(async () => {
      if (!user) {
        return false;
      }
      const result = await accountService.deleteAccount({ id: user.id, role: user.role });
      if (!result.ok) {
        return false;
      }
      await resetPreferences();
      await clearForCurrentUser();
      await clearCurrentUserCache();
      setConfirmOpen(false);
      await signOut();
    });

  return (
    <>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          {variant.backLink ? (
            <Pressable
              accessibilityRole="link"
              onPress={() => router.push(variant.backLink!.href)}
              style={styles.backLink}>
              <Icon name="left" size={18} color={theme.primaryInk} />
              <Text style={[styles.backLinkText, { color: theme.primaryInk }]}>{variant.backLink.label}</Text>
            </Pressable>
          ) : null}
          <Text accessibilityRole="header" style={[Type.h1, { color: theme.text }]}>
            Ustawienia
          </Text>
        </View>

        {user ? (
          <View style={[styles.profile, card]}>
            <View style={[styles.avatar, { backgroundColor: theme.primary }]}>
              <Text style={[styles.avatarText, { color: theme.primaryText }]}>{initialsOf(user.name)}</Text>
            </View>
            <View style={styles.profileTexts}>
              <Text style={[styles.profileName, { color: theme.text }]}>{user.name}</Text>
              <Text style={[styles.profileDescription, { color: theme.textSecondary }]}>{profileDescription(user)}</Text>
            </View>
          </View>
        ) : null}

        <Section title="WYGLĄD">
          <SegmentedControl options={THEME_OPTIONS} value={preference} onChange={setPreference} />
        </Section>

        <Section title="POWIADOMIENIA">
          <View style={[styles.card, card]}>
            {variant.notificationOptions.map((option, index) => (
              <View key={option.key} style={[styles.switchRow, index > 0 && divider]}>
                <View style={styles.rowTexts}>
                  <Text style={[styles.rowTitle, { color: theme.text }]}>{option.title}</Text>
                  <Text style={[styles.rowDescription, { color: theme.textSecondary }]}>{option.description}</Text>
                </View>
                <ToggleSwitch
                  value={preferences.notifications[option.key]}
                  onValueChange={(on) => setNotification(option.key, on)}
                  accessibilityLabel={option.title}
                />
              </View>
            ))}
            {showsReminderLead(variant, preferences) ? (
              <View style={[styles.leadBlock, divider]}>
                <Text style={[styles.leadTitle, { color: theme.textSecondary }]}>Przypomnij przed zajęciami</Text>
                <SegmentedControl
                  options={REMINDER_LEAD_OPTIONS}
                  value={preferences.reminderLeadMinutes}
                  onChange={setReminderLead}
                />
              </View>
            ) : null}
          </View>
        </Section>

        <Section title="PLAN">
          <View style={[styles.card, card]}>
            {variant.exportDescription ? (
              <Pressable accessibilityRole="button" onPress={() => setExportOpen(true)} style={styles.exportRow}>
                <View style={styles.rowTexts}>
                  <Text style={[styles.rowTitle, { color: theme.text }]}>Eksportuj plan (.ics)</Text>
                  <Text style={[styles.rowDescription, { color: theme.textSecondary }]}>{variant.exportDescription}</Text>
                </View>
                <Text style={[styles.exportAction, { color: theme.primaryInk }]}>Pobierz</Text>
              </Pressable>
            ) : null}
            <Pressable
              accessibilityRole="link"
              onPress={() => router.push(variant.planLink.href)}
              style={[styles.linkRow, variant.exportDescription ? divider : null]}>
              <Text style={[styles.rowTitle, { color: theme.text }]}>{variant.planLink.label}</Text>
              <Icon name="right" size={18} color={theme.textSecondary} />
            </Pressable>
          </View>
        </Section>

        <Section title="KONTO">
          <View style={[styles.card, card]}>
            <View style={styles.accountRow}>
              <Text style={[styles.rowTitle, { color: theme.text }]}>Logowanie</Text>
              <Text style={[styles.accountValue, { color: theme.textSecondary }]}>{user?.email}</Text>
            </View>
            <Pressable accessibilityRole="button" onPress={() => void signOut()} style={[styles.accountRow, divider]}>
              <Text style={[styles.rowTitle, { color: theme.text }]}>Wyloguj się</Text>
            </Pressable>
            {variant.canDeleteAccount ? (
              <Pressable accessibilityRole="button" onPress={() => setConfirmOpen(true)} style={[styles.accountRow, divider]}>
                <Text style={[styles.deleteText, { color: theme.danger }]}>Usuń konto i dane</Text>
              </Pressable>
            ) : null}
          </View>
          {variant.accountNote ? (
            <Text style={[styles.accountNote, { color: theme.textSecondary }]}>{variant.accountNote}</Text>
          ) : null}
        </Section>
      </ScrollView>

      <ExportSheet visible={exportOpen} onClose={() => setExportOpen(false)} />

      <Modal visible={confirmOpen} transparent animationType="fade" onRequestClose={() => setConfirmOpen(false)}>
        <View style={[styles.backdrop, { backgroundColor: theme.backdrop }]}>
          <View accessibilityRole="alert" style={[styles.dialog, { backgroundColor: theme.surface }]}>
            <Text style={[styles.dialogTitle, { color: theme.text }]}>Usunąć konto?</Text>
            <Text style={[styles.dialogText, { color: theme.textSecondary }]}>{DELETE_TEXT}</Text>
            {deletion.failed ? <FormError message="Nie udało się usunąć konta. Spróbuj ponownie." /> : null}
            <Button
              label="Usuń konto na stałe"
              variant="danger"
              height={48}
              loading={deletion.busy}
              onPress={() => void confirmDelete()}
            />
            <Button label="Anuluj" variant="secondary" height={48} onPress={() => setConfirmOpen(false)} />
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  content: {
    alignSelf: 'center',
    width: '100%',
    maxWidth: MaxContentWidth,
    paddingHorizontal: 20,
    paddingBottom: 24,
    gap: 18,
  },
  header: {
    paddingTop: 8,
    gap: 6,
  },
  backLink: {
    alignSelf: 'flex-start',
    minHeight: 32,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  backLinkText: {
    fontSize: 15,
    ...font(700),
  },
  profile: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontSize: 18,
    ...font(800),
  },
  profileTexts: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  profileName: {
    fontSize: 16,
    ...font(700),
  },
  profileDescription: {
    fontSize: 13,
    ...font(400),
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
  switchRow: {
    minHeight: 60,
    paddingVertical: 8,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  rowTexts: {
    flex: 1,
    gap: 2,
  },
  rowTitle: {
    fontSize: 15,
    ...font(600),
  },
  rowDescription: {
    fontSize: 12,
    ...font(400),
  },
  leadBlock: {
    paddingTop: 10,
    paddingHorizontal: 14,
    paddingBottom: 14,
    gap: 8,
  },
  leadTitle: {
    fontSize: 13,
    ...font(600),
  },
  exportRow: {
    minHeight: 56,
    paddingVertical: 8,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  exportAction: {
    fontSize: 13,
    ...font(700),
  },
  linkRow: {
    minHeight: 52,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  accountRow: {
    minHeight: 52,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  accountValue: {
    flexShrink: 1,
    fontSize: 13,
    ...font(400),
  },
  deleteText: {
    fontSize: 15,
    ...font(700),
  },
  accountNote: {
    fontSize: 12,
    lineHeight: 17.4,
    ...font(400),
  },
  backdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  dialog: {
    width: '100%',
    maxWidth: 420,
    borderRadius: 22,
    padding: 20,
    gap: 10,
  },
  dialogTitle: {
    fontSize: 19,
    ...font(800),
  },
  dialogText: {
    marginBottom: 6,
    fontSize: 14,
    lineHeight: 21,
    ...font(400),
  },
});
