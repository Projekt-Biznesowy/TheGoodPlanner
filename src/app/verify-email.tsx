import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Icon } from '@/components/icon';
import { Button, FormError, StepHeader, TextField } from '@/components/ui';
import { font, MaxContentWidth, Radius } from '@/constants/theme';
import { AUTH_ERRORS, REQUEST_FAILED, resendCooldownMessage } from '@/data/auth-messages';
import {
  CODE_TTL_SECONDS,
  normalizeEmail,
  normalizeVerificationCode,
  validateResetEmail,
  validateVerificationCode,
} from '@/data/auth-rules';
import { useCountdown } from '@/hooks/use-countdown';
import { useRequest } from '@/hooks/use-request';
import { useTheme } from '@/hooks/use-theme';
import { authService } from '@/services/auth';
import { useSession } from '@/state/session';

function firstParam(value: string | string[] | undefined): string {
  return Array.isArray(value) ? (value[0] ?? '') : (value ?? '');
}

function parsePositiveSeconds(raw: string, fallback: number): number {
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed > 0 ? Math.ceil(parsed) : fallback;
}

function parseNonNegativeSeconds(raw: string, fallback: number): number {
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed >= 0 ? Math.ceil(parsed) : fallback;
}

/** E-mail verification step after sign-up (or unverified sign-in): 6-digit code + resend countdown. */
export default function VerifyEmailScreen() {
  const theme = useTheme();
  const { signInWithSession } = useSession();
  const params = useLocalSearchParams<{
    email?: string | string[];
    expiresInSeconds?: string | string[];
    resendAfterSeconds?: string | string[];
  }>();

  const paramEmail = normalizeEmail(firstParam(params.email));
  const initialTtlSeconds = parsePositiveSeconds(firstParam(params.expiresInSeconds), CODE_TTL_SECONDS);
  const initialResendSeconds = parseNonNegativeSeconds(firstParam(params.resendAfterSeconds), 0);

  const [emailInput, setEmailInput] = useState(paramEmail);
  const [code, setCode] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [serverCodeError, setServerCodeError] = useState<string | null>(null);
  const [codeBlocked, setCodeBlocked] = useState(false);
  const [resentNotice, setResentNotice] = useState(false);
  const [ttlMinutes, setTtlMinutes] = useState(() => Math.max(1, Math.round(initialTtlSeconds / 60)));

  const countdown = useCountdown(initialResendSeconds);
  const verifyRequest = useRequest();
  const resendRequest = useRequest();

  const targetEmail = paramEmail || normalizeEmail(emailInput);
  const emailError = !paramEmail && submitted ? validateResetEmail(targetEmail) : undefined;
  const codeValidationError = submitted ? validateVerificationCode(code) : undefined;
  const codeError = codeBlocked ? undefined : (codeValidationError ?? serverCodeError ?? undefined);

  const back = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/');
    }
  };

  const editEmail = (value: string) => {
    const changed = normalizeEmail(value) !== normalizeEmail(emailInput);
    setEmailInput(value);
    if (changed) {
      setCodeBlocked(false);
      setServerCodeError(null);
      setResentNotice(false);
      countdown.reset();
    }
  };

  const editCode = (value: string) => {
    setCode(value);
    setServerCodeError(null);
  };

  const submit = () => {
    if (codeBlocked || resendRequest.busy) {
      return;
    }
    setSubmitted(true);
    setServerCodeError(null);
    if (validateResetEmail(targetEmail) || validateVerificationCode(code)) {
      return;
    }
    verifyRequest.run(async () => {
      const result = await authService.verifyEmail({
        email: targetEmail,
        code: normalizeVerificationCode(code),
      });
      if (result.ok) {
        await signInWithSession(result.session);
        return;
      }
      if (result.error === 'code-blocked') {
        setCodeBlocked(true);
        setServerCodeError(AUTH_ERRORS.codeBlocked);
        return;
      }
      if (result.error === 'code-expired') {
        setServerCodeError(AUTH_ERRORS.codeExpired);
        return;
      }
      if (result.error === 'invalid-code') {
        setServerCodeError(AUTH_ERRORS.invalidCode);
        return;
      }
      setServerCodeError(AUTH_ERRORS.invalidInput);
    });
  };

  const resend = () => {
    if (countdown.isActive || verifyRequest.busy) {
      return;
    }
    setResentNotice(false);
    if (validateResetEmail(targetEmail)) {
      setSubmitted(true);
      return;
    }
    resendRequest.run(async () => {
      const result = await authService.resendCode({
        email: targetEmail,
        purpose: 'email-verify',
      });
      if (result.ok) {
        setCodeBlocked(false);
        setServerCodeError(null);
        setCode('');
        setSubmitted(false);
        setResentNotice(true);
        setTtlMinutes(Math.max(1, Math.round(result.expiresInSeconds / 60)));
        countdown.start(result.resendAfterSeconds);
        return;
      }
      if (result.error === 'resend-cooldown') {
        countdown.start(result.retryAfterSeconds);
        return;
      }
      return false;
    });
  };

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.background }]} edges={['top', 'bottom']}>
      <View style={styles.shellWidth}>
        <StepHeader step="Weryfikacja konta" backLabel="Wróć" onBack={back} />
      </View>

      <ScrollView style={styles.scroll} contentContainerStyle={styles.main} keyboardShouldPersistTaps="handled">
        <View style={styles.intro}>
          <Text style={[styles.title, { color: theme.text }]}>Potwierdź e-mail</Text>
          <Text style={[styles.lead, { color: theme.textSecondary }]}>
            {paramEmail
              ? `Wpisz 6-cyfrowy kod wysłany na adres ${paramEmail}.`
              : 'Podaj e-mail uczelniany i wpisz 6-cyfrowy kod z wiadomości.'}
          </Text>
        </View>

        {!paramEmail ? (
          <TextField
            label="E-mail uczelniany"
            value={emailInput}
            onChangeText={editEmail}
            placeholder="imie.nazwisko@student.pk.edu.pl"
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="email"
            error={emailError}
          />
        ) : (
          <View style={[styles.targetBox, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <Icon name="inbox" size={18} color={theme.primaryInk} strokeWidth={1.8} />
            <Text style={[styles.targetEmail, { color: theme.text }]} numberOfLines={1}>
              {paramEmail}
            </Text>
          </View>
        )}

        {resentNotice ? (
          <View accessibilityRole="alert" style={[styles.noticeBox, { backgroundColor: theme.successSoft }]}>
            <Icon name="check" size={20} color={theme.success} strokeWidth={1.8} />
            <Text style={[styles.noticeText, { color: theme.text }]}>
              Wysłaliśmy nowy kod na adres {targetEmail}. Kod działa przez {ttlMinutes} minut.
            </Text>
          </View>
        ) : null}

        <TextField
          label="Kod weryfikacyjny"
          value={code}
          onChangeText={editCode}
          placeholder="000000"
          keyboardType="number-pad"
          textContentType="oneTimeCode"
          autoComplete="one-time-code"
          maxLength={12}
          editable={!codeBlocked}
          returnKeyType="done"
          onSubmitEditing={submit}
          hint={codeBlocked ? undefined : 'Wpisz 6 cyfr z otrzymanego e-maila.'}
          error={codeError}
          inputStyle={codeBlocked ? { borderColor: theme.danger } : undefined}
        />

        {codeBlocked ? <FormError message={AUTH_ERRORS.codeBlocked} /> : null}

        <View style={[styles.infoBox, { backgroundColor: theme.primarySoft }]}>
          <Icon name="info" size={20} color={theme.primaryInk} strokeWidth={1.8} />
          <Text style={[styles.infoText, { color: theme.text }]}>
            Kod działa przez {ttlMinutes} minut. Jeśli nie widzisz wiadomości, sprawdź folder spam.
          </Text>
        </View>

        <View style={styles.resendBlock}>
          <Button
            label={
              countdown.isActive
                ? `Wyślij kod ponownie (${countdown.secondsLeft} s)`
                : 'Wyślij nowy kod'
            }
            variant="secondary"
            height={46}
            radius={Radius.md}
            fontSize={15}
            disabled={countdown.isActive || verifyRequest.busy}
            loading={resendRequest.busy}
            onPress={resend}
          />
          {countdown.isActive ? (
            <Text style={[styles.cooldownHint, { color: theme.textSecondary }]}>
              {resendCooldownMessage(countdown.secondsLeft)}
            </Text>
          ) : null}
          {resendRequest.failed ? <FormError message={REQUEST_FAILED.resendCode} /> : null}
        </View>
      </ScrollView>

      <View style={[styles.footer, { borderTopColor: theme.border, backgroundColor: theme.background }]}>
        <View style={[styles.shellWidth, styles.footerContent]}>
          {verifyRequest.failed ? <FormError message={REQUEST_FAILED.verifyEmail} /> : null}
          <Button
            label="Potwierdź kod"
            height={50}
            disabled={codeBlocked || resendRequest.busy}
            loading={verifyRequest.busy}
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
    gap: 18,
  },
  intro: { gap: 6 },
  title: { fontSize: 26, letterSpacing: -0.52, ...font(800) },
  lead: { fontSize: 15, lineHeight: 21.75, ...font(400) },
  targetBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: Radius.md,
    borderWidth: 1,
  },
  targetEmail: { flex: 1, fontSize: 14, ...font(600) },
  noticeBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: Radius.md,
  },
  noticeText: { flex: 1, fontSize: 13, lineHeight: 18.85, ...font(500) },
  infoBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: Radius.md,
  },
  infoText: { flex: 1, fontSize: 13, lineHeight: 18.85, ...font(400) },
  resendBlock: { gap: 8 },
  cooldownHint: { fontSize: 12, textAlign: 'center', ...font(500) },
  footer: { paddingTop: 12, paddingHorizontal: 24, paddingBottom: 12, borderTopWidth: 1 },
  footerContent: { gap: 10 },
});
