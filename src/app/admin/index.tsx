import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Icon } from '@/components/icon';
import { ScreenHeader, TextField } from '@/components/ui';
import { font, MaxContentWidth } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

const GROUP_INFO: Record<string, string> = {
  GL1: 'Informatyka, rok 2 · 62 osoby',
  GL2: 'Informatyka, rok 2 · 60 osób',
  GL3: 'Informatyka, rok 2 · 58 osób',
  GL7: 'Teleinformatyka, rok 2 · 20 osób',
};

const INITIAL_LEADERS: Record<string, string | null> = {
  GL1: 'Ola Mróz',
  GL2: null,
  GL3: 'Kuba Wrona',
  GL7: 'Bartek Lis',
};

/** Admin panel from AdminPanel.dc.html (Figma "Administrator · Plan i starości"). */
export default function AdminPanelScreen() {
  const theme = useTheme();
  const [leaders, setLeaders] = useState(INITIAL_LEADERS);
  const [granting, setGranting] = useState<string | null>(null);
  const [email, setEmail] = useState('j.nowak@student.pk.edu.pl');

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
            style={[styles.heroButton, { backgroundColor: theme.heroButtonBg }]}>
            <Icon name="upload" size={18} color={theme.heroButtonText} />
            <Text style={[styles.heroButtonText, { color: theme.heroButtonText }]}>Wgraj nowy plan</Text>
          </Pressable>
        </View>

        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: theme.textSecondary }]}>STAROŚCI GRUP</Text>
          <Text style={[styles.sectionLead, { color: theme.textSecondary }]}>
            Kto zostaje starostą, ustalacie mailowo poza aplikacją. Tu tylko nadajesz albo odbierasz rolę.
          </Text>
          <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            {Object.keys(leaders).map((code, index) => {
              const leader = leaders[code];
              const open = granting === code;
              return (
                <View
                  key={code}
                  style={[styles.groupRow, index > 0 && { borderTopWidth: 1, borderTopColor: theme.border }]}>
                  <View style={styles.groupLine}>
                    <Text style={[styles.groupCode, { backgroundColor: theme.backgroundElement, color: theme.primaryInk }]}>
                      {code}
                    </Text>
                    <View style={styles.groupTexts}>
                      <Text style={[styles.groupLeader, { color: theme.text }]}>{leader ?? 'Brak starosty'}</Text>
                      <Text style={[styles.groupInfo, { color: theme.textSecondary }]}>{GROUP_INFO[code]}</Text>
                    </View>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => {
                        if (leader) {
                          setLeaders({ ...leaders, [code]: null });
                          setGranting(null);
                        } else {
                          setGranting(open ? null : code);
                        }
                      }}
                      style={[
                        styles.groupButton,
                        leader
                          ? { backgroundColor: theme.surface, borderColor: theme.border, borderWidth: 1 }
                          : { backgroundColor: theme.primarySoft },
                      ]}>
                      <Text style={[styles.groupButtonText, { color: leader ? theme.danger : theme.primaryInk }]}>
                        {leader ? 'Odbierz rolę' : open ? 'Anuluj' : 'Nadaj rolę'}
                      </Text>
                    </Pressable>
                  </View>
                  {!leader && open ? (
                    <View style={styles.grantForm}>
                      <Text style={[styles.grantLabel, { color: theme.textSecondary }]}>E-mail studenta z grupy {code}</Text>
                      <View style={styles.grantRow}>
                        <TextField
                          compact
                          value={email}
                          onChangeText={setEmail}
                          keyboardType="email-address"
                          autoCapitalize="none"
                          containerStyle={styles.grantInputWrap}
                        />
                        <Pressable
                          accessibilityRole="button"
                          onPress={() => {
                            setLeaders({ ...leaders, [code]: 'Jan Nowak' });
                            setGranting(null);
                          }}
                          style={[styles.grantButton, { backgroundColor: theme.primary }]}>
                          <Text style={[styles.groupButtonText, { color: theme.primaryText }]}>Nadaj</Text>
                        </Pressable>
                      </View>
                    </View>
                  ) : null}
                </View>
              );
            })}
          </View>
        </View>

        <Pressable
          accessibilityRole="link"
          onPress={() => router.push('/admin/ustawienia')}
          style={[styles.settings, { backgroundColor: theme.surface, borderColor: theme.border }]}>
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
    gap: 20,
  },
  hero: { borderRadius: 18, padding: 16, gap: 10 },
  heroLabel: { fontSize: 12, letterSpacing: 0.96, ...font(800) },
  heroTitle: { fontSize: 19, ...font(800) },
  heroText: { fontSize: 14, lineHeight: 20.3, ...font(400) },
  heroButton: {
    alignSelf: 'flex-start',
    height: 42,
    paddingHorizontal: 14,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  heroButtonText: { fontSize: 14, ...font(700) },
  section: { gap: 8 },
  sectionTitle: { fontSize: 13, letterSpacing: 0.52, ...font(700) },
  sectionLead: { fontSize: 13, lineHeight: 18.85, ...font(400) },
  card: { borderRadius: 16, borderWidth: 1, overflow: 'hidden' },
  groupRow: { paddingVertical: 10, paddingHorizontal: 14, gap: 8 },
  groupLine: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 12 },
  groupCode: {
    width: 44,
    height: 40,
    borderRadius: 12,
    overflow: 'hidden',
    textAlign: 'center',
    lineHeight: 40,
    fontSize: 13,
    ...font(800),
  },
  groupTexts: { flex: 1, minWidth: 0, gap: 2 },
  groupLeader: { fontSize: 15, ...font(700) },
  groupInfo: { fontSize: 12, ...font(400) },
  groupButton: { height: 36, paddingHorizontal: 12, borderRadius: 10, justifyContent: 'center' },
  groupButtonText: { fontSize: 13, ...font(700) },
  grantForm: { gap: 6 },
  grantLabel: { fontSize: 12, ...font(600) },
  grantRow: { flexDirection: 'row', gap: 8 },
  grantInputWrap: { flex: 1, minWidth: 0 },
  grantButton: { height: 42, paddingHorizontal: 14, borderRadius: 10, justifyContent: 'center' },
  settings: {
    minHeight: 52,
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  settingsText: { fontSize: 15, ...font(600) },
});
