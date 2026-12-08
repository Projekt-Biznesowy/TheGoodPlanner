import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Icon } from '@/components/icon';
import { Button, ErrorState, FormError, LoadingState, SelectField, StepHeader, TextField } from '@/components/ui';
import { font, MaxContentWidth, Radius } from '@/constants/theme';
import { AUTH_ERRORS, REQUEST_FAILED, resendCooldownMessage } from '@/data/auth-messages';
import { normalizeEmail, roleForEmail, validateSignUp } from '@/data/auth-rules';
import { useCohorts } from '@/hooks/use-plan-groups';
import { useRequest } from '@/hooks/use-request';
import { useTheme } from '@/hooks/use-theme';
import { authService } from '@/services/auth';
import { setPendingVerification } from '@/state/pending-verification';

/**
 * Sign-up, step 1 of 2 (Rejestracja.dc.html). Role comes from the PK e-mail domain; verification follows.
 * "Kierunek i rocznik" lists the cohorts of the imported plan; step 2 starts on the one picked here.
 */
export default function SignUpScreen() {
  const theme = useTheme();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const cohorts = useCohorts();
  const [pickedField, setField] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [takenEmail, setTakenEmail] = useState<string | null>(null);
  const [unsupportedEmail, setUnsupportedEmail] = useState<string | null>(null);
  const [signUpError, setSignUpError] = useState<string | null>(null);
  const request = useRequest();

  const normalizedEmail = normalizeEmail(email);
  const detectedRole = roleForEmail(email);
  const isStudent = detectedRole === 'student';
  const fieldOptions = cohorts.cohorts.map((cohort) => ({ value: cohort.label, label: cohort.label }));
  const field = pickedField ?? fieldOptions[0]?.value ?? null;
  // A student signs up with a cohort; the button waits until the cohorts of the imported plan are in.
  const waitsForCohorts = isStudent && !field;

  const errors = submitted ? validateSignUp({ name, email, password }) : {};
  const emailError =
    errors.email ??
    (takenEmail === normalizedEmail
      ? AUTH_ERRORS.emailTaken
      : unsupportedEmail === normalizedEmail
        ? AUTH_ERRORS.unsupportedDomain
        : undefined);

  const emailHint =
    detectedRole === 'student'
      ? 'Wykryta rola z domeny PK: Student'
      : detectedRole === 'lecturer'
        ? 'Wykryta rola z domeny PK: Prowadzący'
        : 'Akceptowane domeny: @student.pk.edu.pl, @doktorant.pk.edu.pl, @pk.edu.pl';

  const back = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/');
    }
  };

  const editName = (value: string) => {
    setName(value);
    setSignUpError(null);
  };

  const editEmail = (value: string) => {
    setEmail(value);
    setTakenEmail(null);
    setUnsupportedEmail(null);
    setSignUpError(null);
  };

  const editPassword = (value: string) => {
    setPassword(value);
    setSignUpError(null);
  };

  const editField = (value: string) => {
    setField(value);
    setSignUpError(null);
  };

  const submit = () => {
    if (waitsForCohorts) {
      return;
    }
    setSubmitted(true);
    setSignUpError(null);
    if (Object.keys(validateSignUp({ name, email, password })).length > 0) {
      return;
    }
    request.run(async () => {
      const result = await authService.signUp({ name, email, password, field: isStudent ? field : null });
      if (result.ok) {
        setPendingVerification(result.email, {
          password,
          name: name.trim(),
          field: isStudent ? field : null,
        });
        router.push({
          pathname: '/verify-email',
          params: {
            email: result.email,
            expiresInSeconds: String(result.expiresInSeconds),
            resendAfterSeconds: String(result.resendAfterSeconds),
          },
        });
        return;
      }
      switch (result.error) {
        case 'email-taken':
          setTakenEmail(normalizeEmail(email));
          return;
        case 'unsupported-domain':
          setUnsupportedEmail(normalizeEmail(email));
          return;
        case 'resend-cooldown':
          setSignUpError(resendCooldownMessage(result.retryAfterSeconds));
          return;
        case 'invalid-input':
          setSignUpError(AUTH_ERRORS.invalidInput);
          return;
        case 'network-error':
          setSignUpError(AUTH_ERRORS.networkError);
          return;
        case 'server-error':
          setSignUpError(AUTH_ERRORS.serverError);
          return;
      }
    });
  };

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.background }]} edges={['top', 'bottom']}>
      <View style={styles.shellWidth}>
        <StepHeader step="Krok 1 z 2" backLabel="Wróć do logowania" onBack={back} />
      </View>

      <ScrollView style={styles.scroll} contentContainerStyle={styles.main} keyboardShouldPersistTaps="handled">
        <View style={styles.intro}>
          <Text style={[styles.title, { color: theme.text }]}>Załóż konto</Text>
          <Text style={[styles.lead, { color: theme.textSecondary }]}>
            Podaj imię, nazwisko i adres uczelniany. Rolę potwierdzimy kodem wysłanym na mail uczelniany.
          </Text>
        </View>

        <View style={styles.fields}>
          <TextField
            label="Imię i nazwisko"
            value={name}
            onChangeText={editName}
            placeholder="np. Kasia Wiśniewska"
            autoCapitalize="words"
            autoComplete="name"
            error={errors.name}
          />
          <TextField
            label="E-mail uczelniany"
            value={email}
            onChangeText={editEmail}
            placeholder="imie.nazwisko@student.pk.edu.pl"
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="email"
            hint={emailHint}
            error={emailError}
          />
          <TextField
            label="Hasło"
            value={password}
            onChangeText={editPassword}
            placeholder="min. 10 znaków"
            secureTextEntry
            autoCapitalize="none"
            autoComplete="new-password"
            error={errors.password}
          />
          {isStudent && field ? (
            <SelectField label="Kierunek i rocznik" value={field} options={fieldOptions} onChange={editField} />
          ) : null}
          {isStudent && cohorts.status === 'loading' ? (
            <LoadingState variant="cards" label="Wczytujemy kierunki i roczniki…" count={1} />
          ) : null}
          {isStudent && cohorts.status === 'error' ? (
            <ErrorState
              variant="banner"
              title="Nie udało się wczytać kierunków"
              description="Bez kierunku nie założysz konta studenta."
              onRetry={cohorts.reload}
            />
          ) : null}
          {isStudent && cohorts.status === 'ready' && !field ? (
            <ErrorState
              variant="banner"
              title="Nie ma jeszcze planu"
              description="Administrator nie wgrał jeszcze planu zajęć. Wróć tu, gdy plan będzie gotowy."
              onRetry={cohorts.reload}
            />
          ) : null}
        </View>

        <View style={[styles.infoBox, { backgroundColor: theme.primarySoft }]}>
          <Icon name="info" size={20} color={theme.primaryInk} strokeWidth={1.8} />
          <Text style={[styles.infoText, { color: theme.text }]}>
            Zbieramy tylko imię, nazwisko i mail uczelniany. Bez numeru telefonu.
          </Text>
        </View>
      </ScrollView>

      <View style={[styles.footer, { borderTopColor: theme.border, backgroundColor: theme.background }]}>
        <View style={[styles.shellWidth, styles.footerContent]}>
          {signUpError ? <FormError message={signUpError} /> : null}
          {request.failed ? <FormError message={REQUEST_FAILED.signUp} /> : null}
          <Button
            label="Załóż konto"
            height={50}
            disabled={waitsForCohorts}
            loading={request.busy}
            onPress={submit}
          />
        </View>
      </View>
    </SafeAreaView>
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
  fields: { gap: 14 },
  infoBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: Radius.md,
  },
  infoText: { flex: 1, fontSize: 13, lineHeight: 18.85, ...font(400) },
  footer: { paddingTop: 12, paddingHorizontal: 24, paddingBottom: 12, borderTopWidth: 1 },
  footerContent: { gap: 10 },
});
