import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Icon } from '@/components/icon';
import { Button, FormError, SelectField, StepHeader } from '@/components/ui';
import { font, MaxContentWidth, Radius } from '@/constants/theme';
import { AUTH_ERRORS, REQUEST_FAILED } from '@/data/auth-messages';
import {
  choiceSummary,
  DEAN_GROUPS,
  exerciseCodes,
  FIELDS,
  type GroupChoice,
  INITIAL_CHOICE,
  initialGroupField,
  labCodes,
  selectDeanGroup,
} from '@/data/groups';
import { useRequest } from '@/hooks/use-request';
import { useTheme } from '@/hooks/use-theme';
import { authService } from '@/services/auth';
import { useSession } from '@/state/session';

const FIELD_OPTIONS = FIELDS.map((field) => ({ value: field, label: field }));

/** Group choice, step 2 of 2 (WyborGrupy.dc.html). Shown once, to a student without groups. */
export default function GroupChoiceScreen() {
  const theme = useTheme();
  const { user, updateUser, signOut } = useSession();
  const [choice, setChoice] = useState<GroupChoice>(() => ({
    ...INITIAL_CHOICE,
    field: initialGroupField(user?.field),
  }));
  const [saveError, setSaveError] = useState<string | null>(null);
  const request = useRequest();

  if (!user) {
    return null;
  }

  const updateChoice = (updater: (current: GroupChoice) => GroupChoice) => {
    setSaveError(null);
    setChoice(updater);
  };

  const save = () => {
    setSaveError(null);
    void request.run(async () => {
      try {
        const updated = await authService.saveGroupChoice(user.id, choice);
        await updateUser(updated);
      } catch (error) {
        const code =
          error && typeof error === 'object' && 'error' in error ? (error as { error?: unknown }).error : undefined;
        switch (code) {
          case 'network-error':
            setSaveError(AUTH_ERRORS.networkError);
            return;
          case 'server-error':
            setSaveError(AUTH_ERRORS.serverError);
            return;
          case 'too-many-attempts':
            setSaveError(AUTH_ERRORS.tooManyAttempts);
            return;
          case 'resend-cooldown':
            setSaveError(AUTH_ERRORS.resendCooldown);
            return;
          default:
            return false;
        }
      }
    });
  };

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.background }]} edges={['top', 'bottom']}>
      <View style={styles.shellWidth}>
        <StepHeader step="Krok 2 z 2" backLabel="Wróć do logowania" onBack={() => void signOut()} />
      </View>

      <ScrollView style={styles.scroll} contentContainerStyle={styles.main}>
        <View style={styles.intro}>
          <Text style={[styles.title, { color: theme.text }]}>Wybierz swoją grupę</Text>
          <Text style={[styles.lead, { color: theme.textSecondary }]}>
            Grupy pochodzą z planu wgranego przez administratora. Z nich ułożymy Twój plan główny.
          </Text>
        </View>

        <SelectField
          label="Kierunek i rocznik"
          value={choice.field}
          options={FIELD_OPTIONS}
          onChange={(field) => updateChoice((current) => ({ ...current, field }))}
        />

        <ChoiceSection
          title="Grupa dziekańska"
          codes={DEAN_GROUPS}
          columns={3}
          value={choice.deanGroup}
          onPick={(deanGroup) => updateChoice((current) => selectDeanGroup(current, deanGroup))}
        />
        <ChoiceSection
          title={`Podgrupa laboratoryjna w ${choice.deanGroup}`}
          codes={labCodes(choice.deanGroup)}
          columns={4}
          value={choice.lab}
          onPick={(lab) => updateChoice((current) => ({ ...current, lab }))}
        />
        <ChoiceSection
          title="Ćwiczenia"
          codes={exerciseCodes(choice.deanGroup)}
          columns={2}
          value={choice.exercise}
          onPick={(exercise) => updateChoice((current) => ({ ...current, exercise }))}
        />

        <View style={[styles.note, { backgroundColor: theme.warningSoft }]}>
          <Icon name="alert" size={20} color={theme.warning} strokeWidth={1.8} />
          <Text style={[styles.noteText, { color: theme.text }]}>
            Grupę wybierasz raz. Późniejszą zmianę zatwierdza starosta Twojej grupy.
          </Text>
        </View>
      </ScrollView>

      <View style={[styles.footer, { borderTopColor: theme.border, backgroundColor: theme.background }]}>
        <View style={[styles.shellWidth, styles.footerContent]}>
          {saveError ? <FormError message={saveError} /> : null}
          {request.failed ? <FormError message={REQUEST_FAILED.saveGroups} /> : null}
          <Button label={`Zapisz wybór: ${choiceSummary(choice)}`} height={50} loading={request.busy} onPress={save} />
        </View>
      </View>
    </SafeAreaView>
  );
}

interface ChoiceSectionProps {
  title: string;
  codes: string[];
  columns: number;
  value: string;
  onPick: (code: string) => void;
}

/** A titled grid of group codes; the picked one is highlighted like in the prototype. */
function ChoiceSection({ title, codes, columns, value, onPick }: ChoiceSectionProps) {
  const theme = useTheme();
  const rows: string[][] = [];
  for (let i = 0; i < codes.length; i += columns) {
    rows.push(codes.slice(i, i + columns));
  }

  return (
    <View style={styles.section}>
      <Text accessibilityRole="header" style={[styles.sectionTitle, { color: theme.textSecondary }]}>
        {title}
      </Text>
      {rows.map((row) => (
        <View key={row.join()} style={styles.row}>
          {row.map((code) => {
            const on = code === value;
            return (
              <Pressable
                key={code}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                onPress={() => onPick(code)}
                style={[
                  styles.chip,
                  {
                    borderColor: on ? theme.primary : theme.border,
                    backgroundColor: on ? theme.primarySoft : theme.surface,
                  },
                ]}>
                <Text style={[styles.chipText, { color: on ? theme.primaryInk : theme.text }]}>{code}</Text>
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  shellWidth: { width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center' },
  scroll: { flex: 1 },
  main: {
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    paddingHorizontal: 24,
    paddingBottom: 24,
    gap: 20,
  },
  intro: { gap: 6 },
  title: { fontSize: 26, letterSpacing: -0.52, ...font(800) },
  lead: { fontSize: 15, lineHeight: 21.75, ...font(400) },
  section: { gap: 8 },
  sectionTitle: { fontSize: 13, ...font(600) },
  row: { flexDirection: 'row', gap: 8 },
  chip: {
    flex: 1,
    minWidth: 0,
    height: 46,
    borderRadius: Radius.md,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipText: { fontSize: 15, ...font(700) },
  note: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: Radius.md,
  },
  noteText: { flex: 1, fontSize: 13, lineHeight: 18.85, ...font(400) },
  footer: { paddingTop: 12, paddingHorizontal: 24, paddingBottom: 12, borderTopWidth: 1 },
  footerContent: { gap: 10 },
});
