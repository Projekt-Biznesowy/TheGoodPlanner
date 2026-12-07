import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Icon } from '@/components/icon';
import { Button, FormError, TextField } from '@/components/ui';
import { font, MaxContentWidth, Radius, Type } from '@/constants/theme';
import {
  AUTH_ERRORS,
  formatWaitDuration,
  REQUEST_FAILED,
  resendCooldownMessage,
  tooManyAttemptsMessage,
} from '@/data/auth-messages';
import {
  CODE_TTL_SECONDS,
  normalizeEmail,
  normalizeVerificationCode,
  validateLogin,
  validatePasswordResetConfirm,
  validateResetEmail,
} from '@/data/auth-rules';
import { useCountdown } from '@/hooks/use-countdown';
import { useRequest } from '@/hooks/use-request';
import { useTheme } from '@/hooks/use-theme';
import { authService, type UserRole } from '@/services/auth';
import { clearPendingVerification, setPendingVerification } from '@/state/pending-verification';
import { useSession } from '@/state/session';

const DEMO_ACCOUNTS: { role: UserRole; label: string }[] = [
  { role: 'student', label: 'Student' },
  { role: 'starosta', label: 'Starosta' },
  { role: 'lecturer', label: 'Prowadząca' },
  { role: 'admin', label: 'Admin' },
];

type LoginView = 'login' | 'reset' | 'reset-confirm' | 'reset-done';

function ttlMinutesFromSeconds(seconds: number): number {
  return Math.max(1, Math.round(seconds / 60));
}

/**
 * Login screen from the prototype (Main.dc.html): e-mail and password, 6-digit code
 * password reset, the eHMS / USOS button, mock-only "KONTA DEMO" shortcuts and navigation to sign-up.
 */
export default function LoginScreen() {
  const theme = useTheme();
  const { signInWithSession, signInDemo, demoSignInAvailable, sessionExpired, clearSessionExpired } = useSession();

  const [view, setView] = useState<LoginView>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [authFailed, setAuthFailed] = useState(false);
  const [signInError, setSignInError] = useState<string | null>(null);
  const [unverifiedEmail, setUnverifiedEmail] = useState<string | null>(null);
  const [usosInfo, setUsosInfo] = useState(false);

  const [resetEmail, setResetEmail] = useState('');
  const [resetSubmitted, setResetSubmitted] = useState(false);
  const [resetRequestError, setResetRequestError] = useState<string | null>(null);
  const [resetFormError, setResetFormError] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState('');
  const [resetTtlMinutes, setResetTtlMinutes] = useState(() => ttlMinutesFromSeconds(CODE_TTL_SECONDS));
  const [resetCode, setResetCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmSubmitted, setConfirmSubmitted] = useState(false);
  const [confirmServerCodeError, setConfirmServerCodeError] = useState<string | null>(null);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const [resetCodeBlocked, setResetCodeBlocked] = useState(false);
  const [resetResentNotice, setResetResentNotice] = useState(false);
  const [resendResetError, setResendResetError] = useState<string | null>(null);

  const resetCountdown = useCountdown();
  const loginRequest = useRequest();
  const resetRequest = useRequest();
  const confirmRequest = useRequest();
  const resendResetRequest = useRequest();

  const errors = submitted ? validateLogin({ email, password }) : {};
  const resetError = (resetSubmitted ? validateResetEmail(resetEmail) : undefined) ?? resetRequestError ?? undefined;
  const confirmErrors = confirmSubmitted ? validatePasswordResetConfirm({ code: resetCode, newPassword }) : {};
  const resetCodeError = resetCodeBlocked
    ? undefined
    : (confirmErrors.code ?? confirmServerCodeError ?? undefined);

  const submitLogin = () => {
    setSubmitted(true);
    setAuthFailed(false);
    setSignInError(null);
    setUnverifiedEmail(null);
    if (Object.keys(validateLogin({ email, password })).length > 0) {
      return;
    }
    loginRequest.run(async () => {
      const result = await authService.signIn(email, password);
      if (result.ok) {
        await signInWithSession(result.session);
        return;
      }
      switch (result.error) {
        case 'invalid-credentials':
          setAuthFailed(true);
          return;
        case 'unverified': {
          const normalized = normalizeEmail(email);
          setPendingVerification(normalized, { password });
          setUnverifiedEmail(normalized);
          return;
        }
        case 'too-many-attempts':
          setSignInError(tooManyAttemptsMessage(result.retryAfterSeconds, 'sign-in'));
          return;
        case 'invalid-input':
          setSignInError(AUTH_ERRORS.invalidInput);
          return;
        case 'network-error':
          setSignInError(AUTH_ERRORS.networkError);
          return;
        case 'server-error':
          setSignInError(AUTH_ERRORS.serverError);
          return;
      }
    });
  };

  const openVerifyEmail = () => {
    const targetEmail = unverifiedEmail ?? normalizeEmail(email);
    router.push({
      pathname: '/verify-email',
      params: {
        email: targetEmail,
        resendAfterSeconds: '0',
      },
    });
  };

  const openReset = () => {
    setResetEmail(email.trim());
    setResetSubmitted(false);
    setResetRequestError(null);
    setResetFormError(null);
    setResendResetError(null);
    setConfirmError(null);
    setView('reset');
  };

  const backToLogin = () => {
    setResetFormError(null);
    setResendResetError(null);
    setConfirmError(null);
    setView('login');
  };

  const openResetConfirmView = (
    targetEmail: string,
    resendAfterSeconds: number,
    options: { ttlSeconds?: number; preserveExistingCodeState?: boolean } = {},
  ) => {
    const isSameTarget = sentTo === targetEmail && options.preserveExistingCodeState;
    setSentTo(targetEmail);
    if (options.ttlSeconds !== undefined) {
      setResetTtlMinutes(ttlMinutesFromSeconds(options.ttlSeconds));
    } else if (!isSameTarget) {
      setResetTtlMinutes(ttlMinutesFromSeconds(CODE_TTL_SECONDS));
    }
    if (!isSameTarget) {
      setResetCode('');
      setNewPassword('');
      setResetCodeBlocked(false);
    }
    setConfirmSubmitted(false);
    setConfirmServerCodeError(null);
    setConfirmError(null);
    setResetResentNotice(false);
    setResendResetError(null);
    resetCountdown.start(resendAfterSeconds);
    setView('reset-confirm');
  };

  const sendReset = () => {
    setResetSubmitted(true);
    setResetRequestError(null);
    setResetFormError(null);
    if (validateResetEmail(resetEmail)) {
      return;
    }
    resetRequest.run(async () => {
      const result = await authService.requestPasswordReset(resetEmail);
      if (result.ok) {
        openResetConfirmView(result.email, result.resendAfterSeconds, { ttlSeconds: result.expiresInSeconds });
        return;
      }
      switch (result.error) {
        case 'resend-cooldown':
          openResetConfirmView(normalizeEmail(resetEmail), result.retryAfterSeconds, {
            preserveExistingCodeState: true,
          });
          return;
        case 'invalid-input':
          setResetRequestError(AUTH_ERRORS.invalidInput);
          return;
        case 'network-error':
          setResetFormError(AUTH_ERRORS.networkError);
          return;
        case 'server-error':
          setResetFormError(AUTH_ERRORS.serverError);
          return;
      }
    });
  };

  const resendResetCode = () => {
    if (resetCountdown.isActive || confirmRequest.busy || !sentTo) {
      return;
    }
    setResetResentNotice(false);
    setResendResetError(null);
    resendResetRequest.run(async () => {
      const result = await authService.resendCode({
        email: sentTo,
        purpose: 'password-reset',
      });
      if (result.ok) {
        setResetCodeBlocked(false);
        setConfirmServerCodeError(null);
        setConfirmError(null);
        setResetCode('');
        setConfirmSubmitted(false);
        setResetResentNotice(true);
        setResetTtlMinutes(ttlMinutesFromSeconds(result.expiresInSeconds));
        resetCountdown.start(result.resendAfterSeconds);
        return;
      }
      switch (result.error) {
        case 'resend-cooldown':
          if (result.retryAfterSeconds > 0) {
            resetCountdown.start(result.retryAfterSeconds);
          } else {
            setResendResetError(AUTH_ERRORS.resendCooldown);
          }
          return;
        case 'invalid-input':
          setResendResetError(AUTH_ERRORS.invalidInput);
          return;
        case 'network-error':
          setResendResetError(AUTH_ERRORS.networkError);
          return;
        case 'server-error':
          setResendResetError(AUTH_ERRORS.serverError);
          return;
      }
    });
  };

  const submitResetConfirm = () => {
    if (resetCodeBlocked || resendResetRequest.busy) {
      return;
    }
    setConfirmSubmitted(true);
    setConfirmServerCodeError(null);
    setConfirmError(null);
    if (Object.keys(validatePasswordResetConfirm({ code: resetCode, newPassword })).length > 0) {
      return;
    }
    confirmRequest.run(async () => {
      const result = await authService.confirmPasswordReset({
        email: sentTo,
        code: normalizeVerificationCode(resetCode),
        newPassword,
      });
      if (result.ok) {
        clearPendingVerification(sentTo);
        setEmail(sentTo);
        setPassword('');
        setSubmitted(false);
        setAuthFailed(false);
        setSignInError(null);
        setUnverifiedEmail(null);
        setConfirmError(null);
        setResendResetError(null);
        resetCountdown.reset();
        setView('reset-done');
        return;
      }
      switch (result.error) {
        case 'code-blocked':
          setResetCodeBlocked(true);
          setConfirmServerCodeError(AUTH_ERRORS.codeBlocked);
          return;
        case 'code-expired':
          setConfirmServerCodeError(AUTH_ERRORS.codeExpired);
          return;
        case 'invalid-code':
          setConfirmServerCodeError(AUTH_ERRORS.invalidCode);
          return;
        case 'too-many-attempts':
          setConfirmError(tooManyAttemptsMessage(result.retryAfterSeconds, 'code'));
          return;
        case 'invalid-input':
          setConfirmError(AUTH_ERRORS.invalidInput);
          return;
        case 'network-error':
          setConfirmError(AUTH_ERRORS.networkError);
          return;
        case 'server-error':
          setConfirmError(AUTH_ERRORS.serverError);
          return;
      }
    });
  };

  const editEmail = (value: string) => {
    setEmail(value);
    setAuthFailed(false);
    setSignInError(null);
    setUnverifiedEmail(null);
  };

  const editPassword = (value: string) => {
    setPassword(value);
    setAuthFailed(false);
    setSignInError(null);
    setUnverifiedEmail(null);
  };

  const editResetEmail = (value: string) => {
    setResetEmail(value);
    setResetRequestError(null);
    setResetFormError(null);
  };

  const editResetCode = (value: string) => {
    setResetCode(value);
    setConfirmServerCodeError(null);
    setConfirmError(null);
  };

  const editNewPassword = (value: string) => {
    setNewPassword(value);
    setConfirmError(null);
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
          {sessionExpired ? (
            <View
              accessibilityRole="alert"
              accessibilityLiveRegion="polite"
              style={[styles.noticeBox, { backgroundColor: theme.warningSoft }]}>
              <Icon name="alert" size={20} color={theme.warning} strokeWidth={1.8} />
              <Text style={[styles.noticeText, { color: theme.text }]}>{AUTH_ERRORS.sessionExpired}</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Zamknij komunikat"
                hitSlop={8}
                onPress={clearSessionExpired}
                style={({ pressed }) => [styles.dismissButton, pressed && styles.pressed]}>
                <Icon name="x" size={16} color={theme.textSecondary} strokeWidth={1.9} />
              </Pressable>
            </View>
          ) : null}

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
              error={errors.password ?? (authFailed ? AUTH_ERRORS.invalidCredentials : undefined)}
            />
          </View>

          {unverifiedEmail ? (
            <View
              accessibilityRole="alert"
              accessibilityLiveRegion="polite"
              style={[styles.unverifiedBox, { backgroundColor: theme.warningSoft }]}>
              <View style={styles.unverifiedRow}>
                <Icon name="alert" size={20} color={theme.warning} strokeWidth={1.8} />
                <Text style={[styles.noticeText, { color: theme.text }]}>{AUTH_ERRORS.unverified}</Text>
              </View>
              <Button
                label="Wpisz kod weryfikacyjny"
                variant="secondary"
                height={42}
                radius={Radius.md}
                fontSize={14}
                onPress={openVerifyEmail}
              />
            </View>
          ) : null}

          {signInError ? <FormError message={signInError} /> : null}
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

          {demoSignInAvailable ? (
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
          ) : null}
        </View>
      ) : null}

      {view === 'reset' ? (
        <View style={[styles.content, styles.resetForm]}>
          <View style={styles.resetIntro}>
            <Text style={[Type.h2, { color: theme.text }]}>Reset hasła</Text>
            <Text style={[styles.resetLead, { color: theme.textSecondary }]}>
              Podaj e-mail uczelniany. Wyślemy na niego kod do ustawienia nowego hasła.
            </Text>
          </View>
          <TextField
            label="E-mail uczelniany"
            value={resetEmail}
            onChangeText={editResetEmail}
            placeholder="imie.nazwisko@pk.edu.pl"
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="email"
            returnKeyType="send"
            onSubmitEditing={sendReset}
            error={resetError}
          />
          {resetFormError ? <FormError message={resetFormError} /> : null}
          {resetRequest.failed ? <FormError message={REQUEST_FAILED.passwordReset} /> : null}
          <Button label="Wyślij kod" height={50} loading={resetRequest.busy} onPress={sendReset} />
          <Text style={[styles.note, { color: theme.textSecondary }]}>
            Logujesz się przez eHMS / USOS? Hasło zmieniasz w systemie uczelni, nie tutaj.
          </Text>
          <Button
            label="Wróć do logowania"
            variant="secondary"
            height={44}
            radius={Radius.md}
            fontSize={15}
            onPress={backToLogin}
          />
        </View>
      ) : null}

      {view === 'reset-confirm' ? (
        <View style={[styles.content, styles.resetForm]}>
          <View style={styles.resetIntro}>
            <Text style={[Type.h2, { color: theme.text }]}>Ustaw nowe hasło</Text>
            <Text style={[styles.resetLead, { color: theme.textSecondary }]}>
              Wpisz 6-cyfrowy kod wysłany na adres {sentTo} i ustaw nowe hasło.
            </Text>
          </View>

          <View accessibilityRole="alert" style={[styles.sentBox, { backgroundColor: theme.successSoft }]}>
            <Text style={[styles.sentTitle, { color: theme.success }]}>Kod wysłany</Text>
            <Text style={[styles.sentText, { color: theme.text }]}>
              {resetResentNotice
                ? `Wysłaliśmy nowy kod na adres ${sentTo}. Kod działa przez ${resetTtlMinutes} minut.`
                : `Sprawdź skrzynkę ${sentTo}. Kod działa przez ${resetTtlMinutes} minut.`}
            </Text>
          </View>

          <TextField
            label="Kod weryfikacyjny"
            value={resetCode}
            onChangeText={editResetCode}
            placeholder="000000"
            keyboardType="number-pad"
            textContentType="oneTimeCode"
            autoComplete="one-time-code"
            maxLength={12}
            editable={!resetCodeBlocked}
            hint={resetCodeBlocked ? undefined : 'Wpisz 6 cyfr z otrzymanego e-maila.'}
            error={resetCodeError}
            inputStyle={resetCodeBlocked ? { borderColor: theme.danger } : undefined}
          />

          {resetCodeBlocked ? <FormError message={AUTH_ERRORS.codeBlocked} /> : null}

          <TextField
            label="Nowe hasło"
            value={newPassword}
            onChangeText={editNewPassword}
            placeholder="min. 10 znaków"
            secureTextEntry
            autoCapitalize="none"
            autoComplete="new-password"
            editable={!resetCodeBlocked}
            returnKeyType="done"
            onSubmitEditing={submitResetConfirm}
            error={confirmErrors.newPassword}
          />

          <View style={styles.resendBlock}>
            <Button
              label={
                resetCountdown.isActive
                  ? `Wyślij kod ponownie (${formatWaitDuration(resetCountdown.secondsLeft)})`
                  : 'Wyślij nowy kod'
              }
              variant="secondary"
              height={46}
              radius={Radius.md}
              fontSize={15}
              disabled={resetCountdown.isActive || confirmRequest.busy}
              loading={resendResetRequest.busy}
              onPress={resendResetCode}
            />
            {resetCountdown.isActive ? (
              <Text style={[styles.cooldownHint, { color: theme.textSecondary }]}>
                {resendCooldownMessage(resetCountdown.secondsLeft)}
              </Text>
            ) : null}
            {resendResetError ? <FormError message={resendResetError} /> : null}
            {resendResetRequest.failed ? <FormError message={REQUEST_FAILED.resendCode} /> : null}
          </View>

          {confirmError ? <FormError message={confirmError} /> : null}
          {confirmRequest.failed ? <FormError message={REQUEST_FAILED.passwordResetConfirm} /> : null}

          <Button
            label="Ustaw nowe hasło"
            height={50}
            disabled={resetCodeBlocked || resendResetRequest.busy}
            loading={confirmRequest.busy}
            onPress={submitResetConfirm}
          />
          <Button
            label="Wróć do logowania"
            variant="secondary"
            height={44}
            radius={Radius.md}
            fontSize={15}
            onPress={backToLogin}
          />
        </View>
      ) : null}

      {view === 'reset-done' ? (
        <View style={[styles.content, styles.resetForm]}>
          <View accessibilityRole="alert" style={[styles.sentBox, { backgroundColor: theme.successSoft }]}>
            <View style={styles.sentHeader}>
              <Icon name="check" size={20} color={theme.success} strokeWidth={1.8} />
              <Text style={[styles.sentTitle, { color: theme.success }]}>Hasło zostało zmienione</Text>
            </View>
            <Text style={[styles.sentText, { color: theme.text }]}>
              Możesz teraz zalogować się nowym hasłem na konto {sentTo}.
            </Text>
          </View>
          <Button label="Wróć do logowania" height={50} onPress={backToLogin} />
        </View>
      ) : null}

      <Text style={[styles.footer, { color: theme.textSecondary }]}>
        Nie masz konta?{' '}
        <Text
          accessibilityRole="link"
          onPress={() => router.push('/sign-up')}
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
  noticeBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: Radius.md,
  },
  noticeText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18.85,
    ...font(500),
  },
  dismissButton: {
    padding: 2,
  },
  unverifiedBox: {
    borderRadius: Radius.md,
    paddingVertical: 12,
    paddingHorizontal: 14,
    gap: 10,
  },
  unverifiedRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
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
  sentHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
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
  resendBlock: {
    gap: 8,
  },
  cooldownHint: {
    fontSize: 12,
    textAlign: 'center',
    ...font(500),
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
