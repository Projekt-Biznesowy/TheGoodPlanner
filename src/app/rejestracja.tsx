import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Icon, type IconName } from '@/components/icon';
import { Button, FormError, SelectField, StepHeader, TextField } from '@/components/ui';
import { font, MaxContentWidth, Radius } from '@/constants/theme';
import { REQUEST_FAILED } from '@/data/auth-messages';
import { normalizeEmail, type SignUpRole, validateSignUp } from '@/data/auth-rules';
import { FIELDS } from '@/data/groups';
import { useRequest } from '@/hooks/use-request';
import { useTheme } from '@/hooks/use-theme';
import { authService } from '@/services/auth';
import { useSession } from '@/state/session';

const ROLE_CARDS: { role: SignUpRole; title: string; description: string; icon: IconName }[] = [
  { role: 'student', title: 'Student', description: 'Plan z Twoich grup, przypomnienia', icon: 'cap' },
  { role: 'prowadzacy', title: 'Prowadzący', description: 'Zgłoszenia zmian, komunikaty', icon: 'monitor' },
];

const FIELD_OPTIONS = FIELDS.map((field) => ({ value: field, label: field }));

const EMAIL_TAKEN = 'Konto z tym adresem już istnieje';

/** Sign-up, step 1 of 2 (Rejestracja.dc.html). Students continue to the group choice. */
export default function SignUpScreen() {
  const theme = useTheme();
  const { signInWithSession } = useSession();

  const [role, setRole] = useState<SignUpRole>('student');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [field, setField] = useState(FIELDS[0]);
  const [submitted, setSubmitted] = useState(false);
  const [takenEmail, setTakenEmail] = useState<string | null>(null);
  const request = useRequest();

  const isStudent = role === 'student';
  const errors = submitted ? validateSignUp({ role, name, email, password }) : {};
  const emailError = errors.email ?? (takenEmail === normalizeEmail(email) ? EMAIL_TAKEN : undefined);

  const back = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/');
    }
  };

  const submit = () => {
    setSubmitted(true);
    if (Object.keys(validateSignUp({ role, name, email, password })).length > 0) {
      return;
    }
    request.run(async () => {
      const result = await authService.signUp({ role, name, email, password, field: isStudent ? field : null });
      if (result.ok) {
        await signInWithSession(result.session);
        return;
      }
      if (result.error === 'email-taken') {
        setTakenEmail(normalizeEmail(email));
        return;
      }
      return false;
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
            Wybierz, kim jesteś na uczelni. Rolę potwierdzimy linkiem wysłanym na mail uczelniany.
          </Text>
        </View>

        <View accessibilityRole="radiogroup" accessibilityLabel="Rola" style={styles.roles}>
          {ROLE_CARDS.map((card) => {
            const on = card.role === role;
            return (
              <Pressable
                key={card.role}
                accessibilityRole="radio"
                accessibilityLabel={`${card.title}: ${card.description}`}
                accessibilityState={{ checked: on }}
                onPress={() => setRole(card.role)}
                style={[
                  styles.roleCard,
                  {
                    borderColor: on ? theme.primary : theme.border,
                    backgroundColor: on ? theme.primarySoft : theme.surface,
                  },
                ]}>
                <Icon name={card.icon} size={28} color={theme.text} strokeWidth={1.8} />
                <Text style={[styles.roleTitle, { color: theme.text }]}>{card.title}</Text>
                <Text style={[styles.roleDescription, { color: theme.textSecondary }]}>{card.description}</Text>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.fields}>
          <TextField
            label="Imię i nazwisko"
            value={name}
            onChangeText={setName}
            placeholder="np. Kasia Wiśniewska"
            autoCapitalize="words"
            autoComplete="name"
            error={errors.name}
          />
          <TextField
            label="E-mail uczelniany"
            value={email}
            onChangeText={setEmail}
            placeholder="imie.nazwisko@pk.edu.pl"
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="email"
            error={emailError}
          />
          <TextField
            label="Hasło"
            value={password}
            onChangeText={setPassword}
            placeholder="min. 10 znaków"
            secureTextEntry
            autoCapitalize="none"
            autoComplete="new-password"
            error={errors.password}
          />
          {isStudent ? (
            <SelectField label="Kierunek i rocznik" value={field} options={FIELD_OPTIONS} onChange={setField} />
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
          {request.failed ? <FormError message={REQUEST_FAILED.signUp} /> : null}
          <Button
            label={isStudent ? 'Załóż konto i wybierz grupę' : 'Załóż konto'}
            height={50}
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
  roles: { flexDirection: 'row', gap: 12 },
  roleCard: {
    flex: 1,
    minWidth: 0,
    borderRadius: Radius.xl,
    borderWidth: 2,
    padding: 16,
    gap: 10,
  },
  roleTitle: { fontSize: 16, ...font(700) },
  roleDescription: { fontSize: 13, lineHeight: 17.55, ...font(400) },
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
