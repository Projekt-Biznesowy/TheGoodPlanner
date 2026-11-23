import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Icon } from '@/components/icon';
import { Button, FormError, TextField } from '@/components/ui';
import { font, MaxContentWidth, Radius, Type } from '@/constants/theme';
import { REQUEST_FAILED } from '@/data/auth-messages';
import { normalizeEmail, validateLogin, validateResetEmail } from '@/data/auth-rules';
import { useRequest } from '@/hooks/use-request';
import { useTheme } from '@/hooks/use-theme';
import { authService, type UserRole } from '@/services/auth';
import { useSession } from '@/state/session';

const DEMO_ACCOUNTS: { role: UserRole; label: string }[] = [
  { role: 'student', label: 'Student' },
  { role: 'starosta', label: 'Starosta' },
  { role: 'prowadzacy', label: 'Prowadząca' },
  { role: 'admin', label: 'Admin' },
];

const INVALID_CREDENTIALS = 'Nieprawidłowy e-mail lub hasło';

type LoginView = 'login' | 'reset' | 'sent';

/**
 * Login screen from the prototype (Main.dc.html): e-mail and password, password reset,
 * the eHMS / USOS button, "KONTA DEMO" shortcuts and the link to sign-up.
 */
export default function LoginScreen() {
  const theme = useTheme();
  const { signInWithSession, signInDemo } = useSession();

  const [view, setView] = useState<LoginView>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [authFailed, setAuthFailed] = useState(false);
  const [usosInfo, setUsosInfo] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetSubmitted, setResetSubmitted] = useState(false);
  const [sentTo, setSentTo] = useState('');
  const loginRequest = useRequest();
  const resetRequest = useRequest();

  const errors = submitted ? validateLogin({ email, password }) : {};
  const resetError = resetSubmitted ? validateResetEmail(resetEmail) : undefined;

  const submitLogin = () => {
    setSubmitted(true);
    if (Object.keys(validateLogin({ email, password })).length > 0) {
      return;
    }
    loginRequest.run(async () => {
      const result = await authService.signIn(email, password);
      if (result.ok) {
        await signInWithSession(result.session);
        return;
      }
      if (result.error === 'invalid-credentials') {
        setAuthFailed(true);
        return;
      }
      return false;
    });
  };

  const openReset = () => {
    setResetEmail(email.trim());
    setResetSubmitted(false);
    setView('reset');
  };

  const sendReset = () => {
    setResetSubmitted(true);
    if (validateResetEmail(resetEmail)) {
      return;
    }
    resetRequest.run(async () => {
      await authService.requestPasswordReset(resetEmail);
      setSentTo(normalizeEmail(resetEmail));
      setView('sent');
    });
  };

  const editEmail = (value: string) => {
    setEmail(value);
    setAuthFailed(false);
  };

  const editPassword = (value: string) => {
    setPassword(value);
    setAuthFailed(false);
  };

  return (
    <ScrollView
      style={{ backgroundColor: theme.background }}
      contentContainerStyle={styles.screen}
      keyboardShouldPersistTaps="handled">
      <View style={[styles.hero, { backgroundColor: theme.heroCard }]}>
        <View style={styles.heroInner}>
          <View style={[styles.logo, { backgroundColor: theme.heroLogoBg }]}>
            <Icon name="logo" size={28} color={theme.heroText} strokeWidth={1.8} />
          </View>
          <View style={styles.heroText}>
            <Text style={[styles.heroTitle, { color: theme.heroText }]}>TheGoodPlanner</Text>
            <Text style={[styles.heroLead, { color: theme.heroTextMuted }]}>
              Twój plan zajęć na Politechnice Krakowskiej. Od studentów dla studentów.
            </Text>
          </View>
        </View>
      </View>

      {view === 'login' ? (
        <View style={[styles.content, styles.loginForm]}>
          <TextField
            label="E-mail uczelniany"
            value={email}
            onChangeText={editEmail}
            placeholder="imie.nazwisko@pk.edu.pl"
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="email"
            error={errors.email}
            inputStyle={authFailed && !errors.email ? { borderColor: theme.danger } : undefined}
          />
          <View style={styles.field}>
            <View style={styles.labelRow}>
              <Text style={[styles.label, { color: theme.textSecondary }]}>Hasło</Text>
              <Pressable accessibilityRole="button" onPress={openReset} hitSlop={8}>
                <Text style={[styles.labelAction, { color: theme.primaryInk }]}>Nie pamiętasz hasła?</Text>
              </Pressable>
            </View>
            <TextField
              accessibilityLabel="Hasło"
              value={password}
              onChangeText={editPassword}
              placeholder="••••••••"
              secureTextEntry
              autoCapitalize="none"
              autoComplete="current-password"
              returnKeyType="go"
              onSubmitEditing={submitLogin}
              error={errors.password ?? (authFailed ? INVALID_CREDENTIALS : undefined)}
            />
          </View>
          {loginRequest.failed ? <FormError message={REQUEST_FAILED.signIn} /> : null}
          <View style={styles.primaryAction}>
            <Button label="Zaloguj się" height={50} loading={loginRequest.busy} onPress={submitLogin} />
          </View>

          <View style={styles.separator}>
            <View style={[styles.separatorLine, { backgroundColor: theme.border }]} />
            <Text style={[styles.separatorText, { color: theme.textSecondary }]}>albo</Text>
            <View style={[styles.separatorLine, { backgroundColor: theme.border }]} />
          </View>

          <Pressable
            accessibilityRole="button"
            onPress={() => setUsosInfo(true)}
            style={({ pressed }) => [
              styles.usosButton,
              { borderColor: theme.border, backgroundColor: theme.surface },
              pressed && styles.pressed,
            ]}>
            <Icon name="building" size={20} color={theme.text} strokeWidth={1.8} />
            <Text style={[styles.usosText, { color: theme.text }]}>Zaloguj przez eHMS / USOS</Text>
          </Pressable>
          {usosInfo ? (
            <View
              accessibilityLiveRegion="polite"
              style={[styles.infoBox, { backgroundColor: theme.primarySoft }]}>
              <Icon name="info" size={20} color={theme.primaryInk} strokeWidth={1.8} />
              <Text style={[styles.infoText, { color: theme.text }]}>
                Logowanie przez eHMS / USOS będzie dostępne później. Na razie zaloguj się mailem uczelnianym i
                hasłem.
              </Text>
            </View>
          ) : null}

          <View style={[styles.demoBox, { borderColor: theme.border }]}>
            <Text style={[styles.demoLabel, { color: theme.textSecondary }]}>KONTA DEMO (tylko w prototypie)</Text>
            <View style={styles.demoRow}>
              {DEMO_ACCOUNTS.map((account) => (
                <Pressable
                  key={account.role}
                  accessibilityRole="button"
                  disabled={loginRequest.busy}
                  onPress={() => loginRequest.run(() => signInDemo(account.role))}
                  style={({ pressed }) => [
                    styles.demoButton,
                    { backgroundColor: theme.backgroundElement },
                    pressed && styles.pressed,
                  ]}>
                  <Text style={[styles.demoButtonText, { color: theme.text }]}>{account.label}</Text>
                </Pressable>
              ))}
            </View>
          </View>
        </View>
      ) : null}

      {view === 'reset' ? (
        <View style={[styles.content, styles.resetForm]}>
          <View style={styles.resetIntro}>
            <Text style={[Type.h2, { color: theme.text }]}>Reset hasła</Text>
            <Text style={[styles.resetLead, { color: theme.textSecondary }]}>
              Podaj e-mail uczelniany. Wyślemy na niego link do ustawienia nowego hasła.
            </Text>
          </View>
          <TextField
            label="E-mail uczelniany"
            value={resetEmail}
            onChangeText={setResetEmail}
            placeholder="imie.nazwisko@pk.edu.pl"
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="email"
            returnKeyType="send"
            onSubmitEditing={sendReset}
            error={resetError}
          />
          {resetRequest.failed ? <FormError message={REQUEST_FAILED.passwordReset} /> : null}
          <Button label="Wyślij link" height={50} loading={resetRequest.busy} onPress={sendReset} />
          <Text style={[styles.note, { color: theme.textSecondary }]}>
            Logujesz się przez eHMS / USOS? Hasło zmieniasz w systemie uczelni, nie tutaj.
          </Text>
          <Button
            label="Wróć do logowania"
            variant="secondary"
            height={44}
            radius={Radius.md}
            fontSize={15}
            onPress={() => setView('login')}
          />
        </View>
      ) : null}

      {view === 'sent' ? (
        <View style={[styles.content, styles.resetForm]}>
          <View accessibilityRole="alert" style={[styles.sentBox, { backgroundColor: theme.successSoft }]}>
            <Text style={[styles.sentTitle, { color: theme.success }]}>Link wysłany</Text>
            <Text style={[styles.sentText, { color: theme.text }]}>
              Sprawdź skrzynkę {sentTo}. Link działa przez 30 minut.
            </Text>
          </View>
          <Button label="Wróć do logowania" height={50} onPress={() => setView('login')} />
        </View>
      ) : null}

      <Text style={[styles.footer, { color: theme.textSecondary }]}>
        Nie masz konta?{' '}
        <Text
          accessibilityRole="link"
          onPress={() => router.push('/rejestracja')}
          style={[styles.footerLink, { color: theme.primaryInk }]}>
          Zarejestruj się
        </Text>
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flexGrow: 1,
  },
  hero: {
    paddingTop: 60,
    paddingHorizontal: 28,
    paddingBottom: 30,
    borderBottomLeftRadius: 32,
    borderBottomRightRadius: 32,
  },
  heroInner: {
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    gap: 16,
  },
  logo: {
    width: 52,
    height: 52,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroText: {
    gap: 6,
  },
  heroTitle: {
    fontSize: 30,
    lineHeight: 33,
    letterSpacing: -0.6,
    ...font(800),
  },
  heroLead: {
    fontSize: 15,
    lineHeight: 21.75,
    ...font(400),
  },
  content: {
    flex: 1,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    paddingHorizontal: 24,
  },
  loginForm: {
    paddingTop: 22,
    gap: 12,
  },
  field: {
    gap: 6,
  },
  labelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
  },
  label: {
    fontSize: 13,
    ...font(700),
  },
  labelAction: {
    fontSize: 13,
    ...font(600),
  },
  primaryAction: {
    marginTop: 2,
  },
  separator: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginVertical: 2,
  },
  separatorLine: {
    flex: 1,
    height: 1,
  },
  separatorText: {
    fontSize: 13,
    ...font(400),
  },
  usosButton: {
    height: 50,
    borderRadius: Radius.lg,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  usosText: {
    fontSize: 15,
    ...font(600),
  },
  infoBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: Radius.md,
  },
  infoText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18.85,
    ...font(400),
  },
  demoBox: {
    marginTop: 6,
    borderRadius: 14,
    borderWidth: 1,
    borderStyle: 'dashed',
    paddingVertical: 10,
    paddingHorizontal: 12,
    gap: 8,
  },
  demoLabel: {
    fontSize: 12,
    ...font(700),
  },
  demoRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  demoButton: {
    flex: 1,
    minWidth: '45%',
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  demoButtonText: {
    fontSize: 12,
    ...font(700),
  },
  resetForm: {
    paddingTop: 26,
    gap: 14,
  },
  resetIntro: {
    gap: 4,
  },
  resetLead: {
    fontSize: 14,
    lineHeight: 20.3,
    ...font(400),
  },
  note: {
    fontSize: 13,
    lineHeight: 18.85,
    ...font(400),
  },
  sentBox: {
    borderRadius: Radius.xl,
    padding: 16,
    gap: 6,
  },
  sentTitle: {
    fontSize: 16,
    ...font(800),
  },
  sentText: {
    fontSize: 14,
    lineHeight: 20.3,
    ...font(400),
  },
  footer: {
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    paddingTop: 14,
    paddingHorizontal: 24,
    paddingBottom: 30,
    textAlign: 'center',
    fontSize: 14,
    ...font(400),
  },
  footerLink: {
    ...font(700),
  },
  pressed: {
    opacity: 0.85,
  },
});
