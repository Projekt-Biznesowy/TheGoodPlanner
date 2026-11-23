import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Icon } from '@/components/icon';
import { BackHeader, Button, SegmentedControl, SelectField, TextField } from '@/components/ui';
import { font, MaxContentWidth } from '@/constants/theme';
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
  const [kind, setKind] = useState<ChangeKind>('room');
  const [scope, setScope] = useState<'occurrence' | 'series'>('occurrence');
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
  const showRoom = kind === 'room' || kind === 'extra';
  const showDate = kind === 'time' || kind === 'extra';
  const cancelling = kind === 'cancellation';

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

  const back = () => (router.canGoBack() ? router.back() : router.replace('/lecturer'));

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.background }]} edges={['top', 'bottom']}>
      <View style={styles.shellWidth}>
        <BackHeader
          title="Zgłoś zmianę"
          subtitle="Zmiana trafi od razu do planu studentów"
          backLabel="Wróć do planu"
          onBack={back}
        />
      </View>

      {done ? (
        <View style={[styles.doneMain, styles.shellWidth]}>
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

            <SegmentedControl
              label="Zakres"
              options={[
                { value: 'occurrence', label: `Tylko ${ORIGINAL_DATE}` },
                { value: 'series', label: `Cała seria od ${ORIGINAL_DATE}` },
              ]}
              value={scope}
              onChange={setScope}
            />

            {showRoom ? <TextField label="Nowa sala" value={room} onChangeText={setRoom} /> : null}

            {showDate ? (
              <View style={styles.dateRow}>
                <SelectField
                  label={kind === 'extra' ? 'Data zajęć dodatkowych' : 'Nowa data'}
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

            <TextField
              label="Komentarz dla studentów (opcjonalnie)"
              value={comment}
              onChangeText={setComment}
              multiline
              numberOfLines={2}
            />
          </ScrollView>

          <View style={[styles.footer, { borderTopColor: theme.border }]}>
            <View style={styles.shellWidth}>
              <Button
                label={saving ? 'Zapisywanie…' : cancelling ? 'Odwołaj zajęcia' : 'Zapisz zmianę w planie'}
                variant={cancelling ? 'danger' : 'primary'}
                loading={saving}
                onPress={save}
              />
            </View>
          </View>
        </>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  shellWidth: { width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center' },
  main: {
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    paddingTop: 8,
    paddingHorizontal: 20,
    paddingBottom: 20,
    gap: 18,
  },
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
  footer: { paddingTop: 12, paddingHorizontal: 20, paddingBottom: 12, borderTopWidth: 1 },
  doneMain: { paddingVertical: 24, paddingHorizontal: 20, gap: 16 },
  doneBox: { borderRadius: 18, padding: 18, gap: 8 },
  doneTitle: { fontSize: 18, ...font(800) },
  doneText: { fontSize: 14, lineHeight: 20.3, ...font(400) },
});
