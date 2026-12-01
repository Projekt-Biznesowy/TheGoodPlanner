import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Icon } from '@/components/icon';
import { ErrorState, FormError, LoadingState, ScreenHeader, TextField } from '@/components/ui';
import { font, MaxContentWidth, Radius, Spacing } from '@/constants/theme';
import { groupActionLabel } from '@/data/role-assignments';
import { useStarostaRoles } from '@/hooks/use-starosta-roles';
import { useTheme } from '@/hooks/use-theme';

/** Admin panel from AdminPanel.dc.html (Figma "Administrator · Plan i starości"). */
export default function AdminPanelScreen() {
  const theme = useTheme();
  const roles = useStarostaRoles();
  const [granting, setGranting] = useState<string | null>(null);
  const [revoking, setRevoking] = useState<string | null>(null);
  const [email, setEmail] = useState('');
  const busy = roles.busyGroup !== null;

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.background }]} edges={['top']}>
      <View style={styles.header}>
        <ScreenHeader eyebrow="Administrator · Informatyka" title="Panel" />
      </View>

      <ScrollView contentContainerStyle={styles.main} showsVerticalScrollIndicator={false}>
        <View style={[styles.hero, { backgroundColor: theme.heroCard }]}>
          <Text style={[styles.heroLabel, { color: theme.heroText }]}>PLAN SEMESTRU</Text>
          <Text style={[styles.heroTitle, { color: theme.heroText }]}>Zimowy 2026/27</Text>
          <Text style={[styles.heroText, { color: theme.heroTextMuted }]}>
            Wgrany 1.10.2026 z pliku XLSX · 1 284 zajęcia · 46 grup i podgrup
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push('/admin/import')}
            style={({ pressed }) => [styles.heroButton, { backgroundColor: theme.heroButtonBg }, pressed && styles.dimmed]}>
            <Icon name="upload" size={18} color={theme.heroButtonText} />
            <Text style={[styles.heroButtonText, { color: theme.heroButtonText }]}>Wgraj nowy plan</Text>
          </Pressable>
        </View>

        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: theme.textSecondary }]}>STAROŚCI GRUP</Text>
          <Text style={[styles.sectionLead, { color: theme.textSecondary }]}>
            Kto zostaje starostą, ustalacie mailowo poza aplikacją. Tu tylko nadajesz albo odbierasz rolę.
          </Text>
          {roles.status === 'loading' ? <LoadingState variant="cards" count={2} /> : null}
          {roles.status === 'error' ? (
            <ErrorState title="Nie udało się wczytać starostów" onRetry={roles.reload} />
          ) : null}
          {roles.status === 'ready' ? (
            <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
              {roles.rows.map((row, index) => {
                const code = row.deanGroup;
                const leader = row.starosta;
                const open = granting === code && !leader;
                const confirming = revoking === code && leader !== null;
                const error = roles.errors[code];
                return (
                  <View
                    key={code}
                    style={[styles.groupRow, index > 0 && { borderTopWidth: 1, borderTopColor: theme.border }]}>
                    <View style={styles.groupLine}>
                      <Text
                        style={[styles.groupCode, { backgroundColor: theme.backgroundElement, color: theme.primaryInk }]}>
                        {code}
                      </Text>
                      <View style={styles.groupTexts}>
                        <Text style={[styles.groupLeader, { color: theme.text }]}>{leader?.name ?? 'Brak starosty'}</Text>
                        <Text style={[styles.groupInfo, { color: theme.textSecondary }]}>{row.info}</Text>
                      </View>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={groupActionLabel({ deanGroup: code, leaderName: leader?.name ?? null, open: open || confirming })}
                        disabled={busy}
                        onPress={() => {
                          roles.clearError(code);
                          if (leader) {
                            setRevoking(confirming ? null : code);
                            setGranting(null);
                          } else {
                            setGranting(open ? null : code);
                            setRevoking(null);
                            setEmail('');
                          }
                        }}
                        style={({ pressed }) => [
                          styles.groupButton,
                          leader
                            ? { backgroundColor: theme.surface, borderColor: theme.border, borderWidth: 1 }
                            : { backgroundColor: theme.primarySoft },
                          (busy || pressed) && styles.dimmed,
                        ]}>
                        <Text style={[styles.groupButtonText, { color: leader ? theme.danger : theme.primaryInk }]}>
                          {leader ? (confirming ? 'Anuluj' : 'Odbierz rolę') : open ? 'Anuluj' : 'Nadaj rolę'}
                        </Text>
                      </Pressable>
                    </View>
                    {confirming && leader ? (
                      <View style={styles.grantForm}>
                        <Text style={[styles.grantLabel, { color: theme.textSecondary }]}>
                          Odebrać rolę starosty: {leader.name}?
                        </Text>
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`Odbierz rolę starosty: ${leader.name}`}
                          disabled={busy}
                          onPress={async () => {
                            if (await roles.revoke(code)) {
                              setRevoking(null);
                            }
                          }}
                          style={({ pressed }) => [
                            styles.grantButton,
                            styles.confirmButton,
                            { backgroundColor: theme.danger },
                            (busy || pressed) && styles.dimmed,
                          ]}>
                          <Text style={[styles.groupButtonText, { color: theme.primaryText }]}>Odbierz</Text>
                        </Pressable>
                      </View>
                    ) : null}
                    {open ? (
                      <View style={styles.grantForm}>
                        <Text style={[styles.grantLabel, { color: theme.textSecondary }]}>E-mail studenta z grupy {code}</Text>
                        <View style={styles.grantRow}>
                          <TextField
                            compact
                            value={email}
                            onChangeText={setEmail}
                            placeholder="np. j.nowak@student.pk.edu.pl"
                            keyboardType="email-address"
                            autoCapitalize="none"
                            accessibilityLabel={`E-mail studenta z grupy ${code}`}
                            containerStyle={styles.grantInputWrap}
                          />
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={`Nadaj rolę starosty w ${code}: ${email.trim()}`}
                            disabled={busy}
                            onPress={async () => {
                              if (await roles.assign(code, email)) {
                                setGranting(null);
                                setEmail('');
                              }
                            }}
                            style={({ pressed }) => [
                              styles.grantButton,
                              { backgroundColor: theme.primary },
                              (busy || pressed) && styles.dimmed,
                            ]}>
                            <Text style={[styles.groupButtonText, { color: theme.primaryText }]}>Nadaj</Text>
                          </Pressable>
                        </View>
                      </View>
                    ) : null}
                    {error ? <FormError message={error} /> : null}
                  </View>
                );
              })}
            </View>
          ) : null}
        </View>

        <Pressable
          accessibilityRole="link"
          onPress={() => router.push('/admin/settings')}
          style={({ pressed }) => [
            styles.settings,
            { backgroundColor: theme.surface, borderColor: theme.border },
            pressed && styles.dimmed,
          ]}>
          <Text style={[styles.settingsText, { color: theme.text }]}>Ustawienia konta</Text>
          <Icon name="right" size={18} color={theme.text} strokeWidth={2} />
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  header: {
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    paddingTop: Spacing.two,
    paddingHorizontal: Spacing.xl,
    paddingBottom: Spacing.md,
  },
  main: {
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    paddingTop: Spacing.one,
    paddingHorizontal: Spacing.xl,
    paddingBottom: Spacing.xxl,
    gap: Spacing.xl,
  },
  hero: { borderRadius: Radius.xxl, padding: Spacing.lg, gap: Spacing.sm + Spacing.half },
  heroLabel: { fontSize: 12, letterSpacing: 0.96, ...font(800) },
  heroTitle: { fontSize: 19, ...font(800) },
  heroText: { fontSize: 14, lineHeight: 20.3, ...font(400) },
  heroButton: {
    alignSelf: 'flex-start',
    minHeight: 42,
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.md + Spacing.half,
    borderRadius: Radius.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  heroButtonText: { fontSize: 14, ...font(700) },
  section: { gap: Spacing.two },
  sectionTitle: { fontSize: 13, letterSpacing: 0.52, ...font(700) },
  sectionLead: { fontSize: 13, lineHeight: 18.85, ...font(400) },
  card: { borderRadius: Radius.xl, borderWidth: 1, overflow: 'hidden' },
  groupRow: { paddingVertical: Spacing.sm + Spacing.half, paddingHorizontal: Spacing.md + Spacing.half, gap: Spacing.two },
  groupLine: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  groupCode: {
    minWidth: 44,
    minHeight: 40,
    paddingHorizontal: Spacing.one + Spacing.half,
    borderRadius: Radius.md,
    overflow: 'hidden',
    textAlign: 'center',
    lineHeight: 40,
    fontSize: 13,
    ...font(800),
  },
  groupTexts: { flex: 1, minWidth: 0, gap: Spacing.half },
  groupLeader: { fontSize: 15, ...font(700) },
  groupInfo: { fontSize: 12, ...font(400) },
  groupButton: {
    minHeight: 36,
    paddingVertical: Spacing.one,
    paddingHorizontal: Spacing.md,
    borderRadius: Radius.sm,
    justifyContent: 'center',
  },
  groupButtonText: { fontSize: 13, ...font(700) },
  grantForm: { gap: Spacing.one + Spacing.half },
  grantLabel: { fontSize: 12, ...font(600) },
  grantRow: { flexDirection: 'row', gap: Spacing.two },
  grantInputWrap: { flex: 1, minWidth: 0 },
  grantButton: {
    minHeight: 42,
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.md + Spacing.half,
    borderRadius: Radius.sm,
    justifyContent: 'center',
  },
  confirmButton: { alignSelf: 'flex-start' },
  dimmed: { opacity: 0.6 },
  settings: {
    minHeight: 52,
    borderRadius: Radius.xl,
    borderWidth: 1,
    paddingHorizontal: Spacing.md + Spacing.half,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  settingsText: { fontSize: 15, ...font(600) },
});
