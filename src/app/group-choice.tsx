import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Icon } from '@/components/icon';
import { Button, ErrorState, FormError, LoadingState, SelectField, StepHeader } from '@/components/ui';
import { font, MaxContentWidth, Radius } from '@/constants/theme';
import { AUTH_ERRORS, REQUEST_FAILED } from '@/data/auth-messages';
import { choiceSummary } from '@/data/groups';
import {
  choiceSections,
  fixedSectionHint,
  type GroupPicks,
  initialCohortId,
  pickGroup,
  planChoice,
  sectionColumns,
  sectionTitle,
} from '@/data/plan-groups';
import { useCohortGroups, useCohorts } from '@/hooks/use-plan-groups';
import { useRequest } from '@/hooks/use-request';
import { useTheme } from '@/hooks/use-theme';
import { authService } from '@/services/auth';
import type { GroupKind } from '@/services/group-changes-types';
import { useSession } from '@/state/session';

/**
 * Group choice, step 2 of 2 (WyborGrupy.dc.html). Shown once, to a student without groups.
 * Cohorts and groups come from the imported plan; the sections follow the picked cohort's plan.
 */
export default function GroupChoiceScreen() {
  const theme = useTheme();
  const { user, updateUser, signOut } = useSession();
  const cohorts = useCohorts();
  const [pickedCohort, setPickedCohort] = useState<string | null>(null);
  const cohortId = pickedCohort ?? initialCohortId(cohorts.cohorts, user?.field);
  const groups = useCohortGroups(cohorts.status === 'ready' ? cohortId : null);
  const [picks, setPicks] = useState<{ cohortId: string | null; picks: GroupPicks }>({ cohortId: null, picks: {} });
  const [saveError, setSaveError] = useState<string | null>(null);
  const request = useRequest();

  if (!user) {
    return null;
  }

  const currentPicks = picks.cohortId === cohortId ? picks.picks : {};
  const data = groups.status === 'ready' ? groups.data : null;
  const sections = data ? choiceSections(data.groups, currentPicks) : [];
  const choice = data ? planChoice(data.cohort, data.groups, currentPicks) : null;

  const pickCohort = (id: string) => {
    setSaveError(null);
    setPickedCohort(id);
  };

  const pick = (kind: GroupKind, code: string) => {
    if (data) {
      setSaveError(null);
      setPicks({ cohortId, picks: pickGroup(data.groups, currentPicks, kind, code) });
    }
  };

  const save = () => {
    if (!choice) {
      return;
    }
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

        {cohorts.status === 'loading' ? <LoadingState variant="cards" label="Wczytujemy roczniki…" count={3} /> : null}

        {cohorts.status === 'error' ? (
          <ErrorState
            variant="screen"
            title="Nie udało się wczytać roczników"
            description="Sprawdź połączenie i spróbuj ponownie."
            onRetry={cohorts.reload}
          />
        ) : null}

        {cohorts.status === 'ready' && cohorts.cohorts.length === 0 ? (
          <ErrorState
            variant="screen"
            title="Nie ma jeszcze planu"
            description="Administrator nie wgrał jeszcze planu zajęć. Wróć tu, gdy plan będzie gotowy."
            onRetry={cohorts.reload}
          />
        ) : null}

        {cohorts.status === 'ready' && cohortId ? (
          <SelectField
            label="Kierunek i rocznik"
            value={cohortId}
            options={cohorts.cohorts.map((cohort) => ({ value: cohort.id, label: cohort.label }))}
            onChange={pickCohort}
          />
        ) : null}

        {cohorts.status === 'ready' && cohortId && groups.status === 'loading' ? (
          <LoadingState variant="cards" label="Wczytujemy grupy…" count={2} />
        ) : null}

        {groups.status === 'error' ? (
          <ErrorState title="Nie udało się wczytać grup" onRetry={groups.reload} />
        ) : null}

        {sections.map((section) => {
          const codes = section.options.map((group) => group.code);
          const hint = section.fixed ? fixedSectionHint(section.options[0]) : null;
          return (
            <ChoiceSection
              key={section.kind}
              title={sectionTitle(section.kind)}
              codes={codes}
              columns={sectionColumns(codes)}
              value={section.picked}
              hint={hint}
              onPick={(code) => pick(section.kind, code)}
            />
          );
        })}

        {data && sections.length === 0 ? (
          <View style={[styles.note, { backgroundColor: theme.primarySoft }]}>
            <Icon name="info" size={20} color={theme.primaryInk} strokeWidth={1.8} />
            <Text style={[styles.noteText, { color: theme.text }]}>
              W tym roczniku plan nie dzieli studentów na grupy. Zobaczysz zajęcia całego rocznika.
            </Text>
          </View>
        ) : null}

        {sections.length > 0 ? (
          <View style={[styles.note, { backgroundColor: theme.warningSoft }]}>
            <Icon name="alert" size={20} color={theme.warning} strokeWidth={1.8} />
            <Text style={[styles.noteText, { color: theme.text }]}>
              Grupę wybierasz raz. Późniejszą zmianę zatwierdza starosta Twojej grupy.
            </Text>
          </View>
        ) : null}
      </ScrollView>

      <View style={[styles.footer, { borderTopColor: theme.border, backgroundColor: theme.background }]}>
        <View style={[styles.shellWidth, styles.footerContent]}>
          {saveError ? <FormError message={saveError} /> : null}
          {request.failed ? <FormError message={REQUEST_FAILED.saveGroups} /> : null}
          <Button
            label={choice ? `Zapisz wybór: ${choiceSummary(choice)}` : 'Zapisz wybór'}
            height={50}
            disabled={!choice}
            loading={request.busy}
            onPress={save}
          />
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
  /** Line under a section with one fitting group, e.g. "C2 łączy GL3 i GL4." */
  hint?: string | null;
  onPick: (code: string) => void;
}

/** A titled grid of group codes; the picked one is highlighted like in the prototype. */
function ChoiceSection({ title, codes, columns, value, hint, onPick }: ChoiceSectionProps) {
  const theme = useTheme();
  const rows: string[][] = [];
  for (let i = 0; i < codes.length; i += columns) {
    rows.push(codes.slice(i, i + columns));
  }
  // Empty cells keep the chips of a short last row as wide as the ones above.
  const fillers = rows.length > 1 ? columns - rows[rows.length - 1].length : 0;

  return (
    <View style={styles.section}>
      <Text accessibilityRole="header" style={[styles.sectionTitle, { color: theme.textSecondary }]}>
        {title}
      </Text>
      {rows.map((row, rowIndex) => (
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
          {rowIndex === rows.length - 1
            ? Array.from({ length: fillers }, (_, i) => <View key={`filler-${i}`} style={styles.filler} />)
            : null}
        </View>
      ))}
      {hint ? <Text style={[styles.hint, { color: theme.textSecondary }]}>{hint}</Text> : null}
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
    minHeight: 46,
    paddingVertical: 6,
    borderRadius: Radius.md,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipText: { fontSize: 15, paddingHorizontal: 8, textAlign: 'center', ...font(700) },
  filler: { flex: 1 },
  hint: { fontSize: 13, lineHeight: 18.85, ...font(400) },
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
