import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Icon } from '@/components/icon';
import { BackHeader } from '@/components/ui/back-header';
import { Button } from '@/components/ui/button';
import { SelectField } from '@/components/ui/select-field';
import { font } from '@/constants/theme';
import {
  cancelNote,
  CHANGE_KINDS,
  DATE_OPTIONS,
  describeChange,
  ORIGINAL_DATE,
  pushNote,
  TIME_OPTIONS,
  toNotice,
  type ChangeFormValues,
} from '@/data/change-form';
import { LECTURER_CLASSES } from '@/data/mock-lecturer';
import type { ChangeKind } from '@/data/schedule-changes';
import { useTheme } from '@/hooks/use-theme';
import { useSchedule } from '@/state/schedule-store';

const SAVE_DELAY_MS = 900;

/** "Zgłoś zmianę" from ProwadzacyZmiana.dc.html (Figma "Prowadzący · Zgłoś zmianę"). */
export default function ChangeNoticeScreen() {
  const theme = useTheme();
  const { applyChange } = useSchedule();
  const [classId, setClassId] = useState(LECTURER_CLASSES[0].id);
  const [kind, setKind] = useState<ChangeKind>('sala');
  const [scope, setScope] = useState<'termin' | 'seria'>('termin');
  const [room, setRoom] = useState('3.12');
  const [dayId, setDayId] = useState('thu-12');
  const [time, setTime] = useState('12:15');
  const [comment, setComment] = useState('W 2.14 nie działa rzutnik.');
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (timer.current) {
      clearTimeout(timer.current);
    }
  }, []);

  const cls = LECTURER_CLASSES.find((c) => c.id === classId) ?? LECTURER_CLASSES[0];
  const date = DATE_OPTIONS.find((d) => d.dayId === dayId) ?? DATE_OPTIONS[3];
  const form: ChangeFormValues = { kind, scope, room, date, time };
  const showRoom = kind === 'sala' || kind === 'dodatkowe';
  const showDate = kind === 'termin' || kind === 'dodatkowe';
  const cancelling = kind === 'odwolanie';

  const save = () => {
    if (saving) {
      return;
    }
    setSaving(true);
    timer.current = setTimeout(() => {
      const notice = toNotice(cls, form);
      if (notice) {
        applyChange(notice);
      }
      setSaving(false);
      setDone(true);
    }, SAVE_DELAY_MS);
  };

  const back = () => (router.canGoBack() ? router.back() : router.replace('/prowadzacy'));

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.background }]} edges={['top', 'bottom']}>
      <BackHeader
        title="Zgłoś zmianę"
        subtitle="Zmiana trafi od razu do planu studentów"
        backLabel="Wróć do planu"
        onBack={back}
      />

      {done ? (
        <View style={styles.doneMain}>
          <View accessibilityRole="summary" style={[styles.doneBox, { backgroundColor: theme.successSoft }]}>
            <Icon name="check" size={32} color={theme.success} strokeWidth={2} />
            <Text style={[styles.doneTitle, { color: theme.success }]}>Plan zaktualizowany</Text>
            <Text style={[styles.doneText, { color: theme.text }]}>{describeChange(cls, form)}</Text>
            <Text style={[styles.doneText, { color: theme.text }]}>{pushNote(cls)}</Text>
          </View>
          <Button label="Wróć do planu" onPress={back} height={50} fontSize={15} />
          <Button label="Zgłoś kolejną zmianę" variant="secondary" onPress={() => setDone(false)} height={50} fontSize={15} />
        </View>
      ) : (
        <>
          <ScrollView contentContainerStyle={styles.main} keyboardShouldPersistTaps="handled">
            <SelectField
              label="Zajęcia"
              value={classId}
              options={LECTURER_CLASSES.map((c) => ({ value: c.id, label: c.label }))}
              onChange={setClassId}
            />

            <View style={styles.section}>
              <Text style={[styles.label, { color: theme.textSecondary }]}>Rodzaj zmiany</Text>
              <View style={styles.kinds}>
                {CHANGE_KINDS.map((option) => {
                  const on = option.kind === kind;
                  return (
                    <Pressable
                      key={option.kind}
                      accessibilityRole="button"
                      accessibilityState={{ selected: on }}
                      onPress={() => setKind(option.kind)}
                      style={[
                        styles.kind,
                        {
                          borderColor: on ? theme.primary : theme.border,
                          backgroundColor: on ? theme.primarySoft : theme.surface,
                        },
                      ]}>
                      <Text style={[styles.kindText, { color: on ? theme.primaryInk : theme.text }]}>{option.label}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View style={styles.section}>
              <Text style={[styles.label, { color: theme.textSecondary }]}>Zakres</Text>
              <View accessibilityRole="radiogroup" style={[styles.segment, { backgroundColor: theme.backgroundElement }]}>
                {(
                  [
                    { id: 'termin', label: `Tylko ${ORIGINAL_DATE}` },
                    { id: 'seria', label: `Cała seria od ${ORIGINAL_DATE}` },
                  ] as const
                ).map((option) => {
                  const on = option.id === scope;
                  return (
                    <Pressable
                      key={option.id}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: on }}
                      onPress={() => setScope(option.id)}
                      style={[styles.segmentItem, on && [styles.segmentOn, { backgroundColor: theme.surface, shadowColor: theme.shadow }]]}>
                      <Text style={[styles.segmentText, { color: on ? theme.text : theme.textSecondary }]}>{option.label}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {showRoom ? (
              <View style={styles.section}>
                <Text style={[styles.label, { color: theme.textSecondary }]}>Nowa sala</Text>
                <TextInput
                  value={room}
                  onChangeText={setRoom}
                  style={[styles.input, { borderColor: theme.border, backgroundColor: theme.surface, color: theme.text }]}
                />
              </View>
            ) : null}

            {showDate ? (
              <View style={styles.dateRow}>
                <SelectField
                  label={kind === 'dodatkowe' ? 'Data zajęć dodatkowych' : 'Nowa data'}
                  value={dayId}
                  options={DATE_OPTIONS.map((d) => ({ value: d.dayId, label: d.label }))}
                  onChange={setDayId}
                />
                <SelectField
                  label="Godzina"
                  value={time}
                  options={TIME_OPTIONS.map((t) => ({ value: t, label: t }))}
                  onChange={setTime}
                />
              </View>
            ) : null}

            {cancelling ? (
              <Text style={[styles.cancelNote, { backgroundColor: theme.dangerSoft, color: theme.danger }]}>
                {cancelNote(cls, scope)}
              </Text>
            ) : null}

            <View style={styles.section}>
              <Text style={[styles.label, { color: theme.textSecondary }]}>Komentarz dla studentów (opcjonalnie)</Text>
              <TextInput
                value={comment}
                onChangeText={setComment}
                multiline
                numberOfLines={2}
                style={[styles.textarea, { borderColor: theme.border, backgroundColor: theme.surface, color: theme.text }]}
              />
            </View>
          </ScrollView>

          <View style={[styles.footer, { borderTopColor: theme.border }]}>
            <Button
              label={saving ? 'Zapisywanie…' : cancelling ? 'Odwołaj zajęcia' : 'Zapisz zmianę w planie'}
              variant={cancelling ? 'danger' : 'primary'}
              loading={saving}
              onPress={save}
            />
          </View>
        </>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  main: { paddingTop: 8, paddingHorizontal: 20, paddingBottom: 20, gap: 18 },
  section: { gap: 8 },
  label: { fontSize: 13, ...font(700) },
  kinds: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  kind: {
    width: '48.5%',
    flexGrow: 1,
    height: 46,
    borderRadius: 12,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  kindText: { fontSize: 14, ...font(700) },
  segment: { flexDirection: 'row', gap: 4, padding: 4, borderRadius: 12 },
  segmentItem: { flex: 1, height: 36, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  segmentOn: { shadowOffset: { width: 0, height: 1 }, shadowOpacity: 1, shadowRadius: 3, elevation: 1 },
  segmentText: { fontSize: 13, ...font(700) },
  input: { height: 48, borderRadius: 12, borderWidth: 1, paddingHorizontal: 14, fontSize: 15, ...font(400) },
  dateRow: { flexDirection: 'row', gap: 10 },
  cancelNote: {
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 14,
    fontSize: 14,
    lineHeight: 20.3,
    overflow: 'hidden',
    ...font(600),
  },
  textarea: {
    minHeight: 68,
    borderRadius: 12,
    borderWidth: 1,
    paddingVertical: 12,
    paddingHorizontal: 14,
    fontSize: 15,
    lineHeight: 21.75,
    textAlignVertical: 'top',
    ...font(400),
  },
  footer: { paddingTop: 12, paddingHorizontal: 20, paddingBottom: 12, borderTopWidth: 1 },
  doneMain: { paddingVertical: 24, paddingHorizontal: 20, gap: 16 },
  doneBox: { borderRadius: 18, padding: 18, gap: 8 },
  doneTitle: { fontSize: 18, ...font(800) },
  doneText: { fontSize: 14, lineHeight: 20.3, ...font(400) },
});
