import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Icon } from '@/components/icon';
import { TypeBadge } from '@/components/ui/type-badge';
import { font, Type } from '@/constants/theme';
import { LECTURER_HEADER, LECTURER_LATER, LECTURER_NOW } from '@/data/mock-lecturer';
import { useTheme } from '@/hooks/use-theme';

/** Lecturer's plan from ProwadzacyPlan.dc.html (Figma "Prowadzący · Plan dnia i link Teams"). */
export default function LecturerPlanScreen() {
  const theme = useTheme();
  const [teamsEditing, setTeamsEditing] = useState(false);
  const [teamsSaved, setTeamsSaved] = useState(false);

  const openChange = () => router.push('/prowadzacy/zmiana');

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.background }]} edges={['top']}>
      <View style={styles.header}>
        <Text style={[styles.headerDate, { color: theme.textSecondary }]}>{LECTURER_HEADER}</Text>
        <View style={styles.headerRow}>
          <Text style={[Type.h1, { color: theme.text }]}>Mój plan</Text>
          <Pressable
            accessibilityLabel="Powiadomienia, 2 nieprzeczytane"
            onPress={() => router.push('/prowadzacy/powiadomienia')}
            style={[styles.bell, { backgroundColor: theme.primarySoft }]}>
            <Icon name="bell" size={22} color={theme.primaryInk} />
            <View style={[styles.bellBadge, { backgroundColor: theme.danger }]}>
              <Text style={styles.bellBadgeText}>2</Text>
            </View>
          </Pressable>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.main} showsVerticalScrollIndicator={false}>
        <Pressable
          accessibilityRole="link"
          onPress={() => router.push('/prowadzacy/propozycje')}
          style={[styles.proposals, { backgroundColor: theme.warningSoft }]}>
          <View style={[styles.proposalsCount, { backgroundColor: theme.warning }]}>
            <Text style={[styles.proposalsCountText, { color: theme.onWarning }]}>2</Text>
          </View>
          <View style={styles.flex}>
            <Text style={[styles.proposalsTitle, { color: theme.text }]}>Propozycje zmiany sali</Text>
            <Text style={[styles.muted13, { color: theme.textSecondary }]}>Od starostów GL1 i GL7 · decydujesz Ty</Text>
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
              onPress={() => router.push('/prowadzacy/komunikat')}
              style={[styles.nowAction, { backgroundColor: theme.backgroundElement }]}>
              <Text style={[styles.action13, { color: theme.text }]}>Komunikat do grupy</Text>
            </Pressable>
          </View>
        </View>

        {LECTURER_LATER.map((item) => (
          <View key={item.id} style={styles.laterRow}>
            <View style={styles.laterTime}>
              <Text style={[styles.laterFrom, { color: theme.text }]}>{item.from}</Text>
              <Text style={[styles.laterTo, { color: theme.textSecondary }]}>{item.to}</Text>
            </View>
            <View style={[styles.laterCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
              <View style={styles.laterHead}>
                <TypeBadge kind={item.kind} />
                <Text style={[styles.laterTitle, { color: theme.text }]}>{item.title}</Text>
              </View>
              <Text style={[styles.muted13, { color: theme.textSecondary }]}>{item.description}</Text>
              <View style={styles.laterActions}>
                <Pressable onPress={openChange} style={[styles.smallAction, { backgroundColor: theme.backgroundElement }]}>
                  <Text style={[styles.action13, { color: theme.text }]}>Zgłoś zmianę</Text>
                </Pressable>
                {item.teams ? (
                  <Pressable
                    onPress={() => setTeamsEditing((open) => !open)}
                    style={[
                      styles.smallAction,
                      styles.teamsButton,
                      { borderColor: teamsSaved ? theme.success : theme.border },
                    ]}>
                    <Text style={[styles.action13, { color: theme.primaryInk }]}>
                      {teamsSaved ? 'Link Teams dodany · zmień' : '+ Link do Teams'}
                    </Text>
                  </Pressable>
                ) : null}
              </View>
              {item.teams && teamsEditing ? (
                <View style={styles.teamsForm}>
                  <Text style={[styles.teamsLabel, { color: theme.textSecondary }]}>
                    Link do spotkania w Teams (opcjonalnie)
                  </Text>
                  <TextInput
                    placeholder="https://teams.microsoft.com/l/meetup-join/…"
                    placeholderTextColor={theme.textSecondary}
                    keyboardType="url"
                    autoCapitalize="none"
                    style={[styles.teamsInput, { borderColor: theme.border, backgroundColor: theme.surface, color: theme.text }]}
                  />
                  <Pressable
                    onPress={() => {
                      setTeamsSaved(true);
                      setTeamsEditing(false);
                    }}
                    style={[styles.teamsSave, { backgroundColor: theme.primary }]}>
                    <Text style={[styles.action13, { color: theme.primaryText }]}>Zapisz link</Text>
                  </Pressable>
                </View>
              ) : null}
            </View>
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  flex: { flex: 1, gap: 2 },
  gap2: { gap: 2 },
  header: {
    paddingTop: 8,
    paddingHorizontal: 20,
    paddingBottom: 12,
    gap: 4,
  },
  headerDate: { fontSize: 13, ...font(600) },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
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
    alignItems: 'center',
    justifyContent: 'center',
  },
  bellBadgeText: { color: '#FFFFFF', fontSize: 11, ...font(800) },
  main: {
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
  laterRow: { flexDirection: 'row', gap: 12 },
  laterTime: { width: 44, paddingTop: 12, gap: 2 },
  laterFrom: { fontSize: 14, ...font(700) },
  laterTo: { fontSize: 12, ...font(400) },
  laterCard: {
    flex: 1,
    minWidth: 0,
    borderRadius: 16,
    borderWidth: 1,
    paddingVertical: 12,
    paddingHorizontal: 14,
    gap: 8,
  },
  laterHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  laterTitle: { fontSize: 15, flexShrink: 1, ...font(700) },
  laterActions: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  smallAction: {
    height: 34,
    paddingHorizontal: 12,
    borderRadius: 10,
    justifyContent: 'center',
  },
  teamsButton: { borderWidth: 1, borderStyle: 'dashed', backgroundColor: 'transparent' },
  teamsForm: { gap: 6 },
  teamsLabel: { fontSize: 12, ...font(600) },
  teamsInput: {
    height: 42,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 14,
    ...font(400),
  },
  teamsSave: {
    alignSelf: 'flex-start',
    height: 36,
    paddingHorizontal: 14,
    borderRadius: 10,
    justifyContent: 'center',
  },
});
