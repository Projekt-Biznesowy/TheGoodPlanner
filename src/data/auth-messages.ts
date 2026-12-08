/**
 * Shown when a login, verification, password-reset or onboarding request fails
 * for a reason the screen cannot point at a field (e.g. network error).
 */
export const REQUEST_FAILED = {
  signIn: 'Nie udało się zalogować. Spróbuj ponownie.',
  passwordReset: 'Nie udało się wysłać kodu. Spróbuj ponownie.',
  passwordResetConfirm: 'Nie udało się ustawić nowego hasła. Spróbuj ponownie.',
  verifyEmail: 'Nie udało się potwierdzić kodu. Spróbuj ponownie.',
  resendCode: 'Nie udało się ponownie wysłać kodu. Spróbuj ponownie.',
  signUp: 'Nie udało się założyć konta. Spróbuj ponownie.',
  saveGroups: 'Nie udało się zapisać wyboru. Spróbuj ponownie.',
} as const;

/** Shared Polish error copy for domain validation, verification codes, and auth states. */
export const AUTH_ERRORS = {
  invalidCredentials: 'Nieprawidłowy e-mail lub hasło',
  emailTaken: 'Konto z tym adresem już istnieje',
  unsupportedDomain:
    'Użyj uczelnianego adresu e-mail PK (@student.pk.edu.pl, @doktorant.pk.edu.pl lub @pk.edu.pl).',
  unverified: 'Konto nie zostało jeszcze potwierdzone. Wpisz 6-cyfrowy kod wysłany na mail uczelniany.',
  invalidCode: 'Nieprawidłowy kod. Sprawdź wiadomość e-mail i spróbuj ponownie.',
  codeExpired: 'Kod wygasł. Wyślij nowy kod, aby kontynuować.',
  codeBlocked: 'Przekroczono limit 5 prób wpisania kodu. Wyślij nowy kod, aby spróbować ponownie.',
  tooManyAttempts: 'Za dużo prób logowania. Spróbuj ponownie za kilka minut.',
  tooManyCodeAttempts: 'Za dużo nieudanych prób. Spróbuj ponownie za kilka minut.',
  resendCooldown: 'Odczekaj chwilę przed wysłaniem kolejnego kodu.',
  sessionExpired: 'Twoja sesja wygasła. Zaloguj się ponownie.',
  invalidInput: 'Sprawdź poprawność wpisanych danych.',
  networkError: 'Brak połączenia z serwerem. Sprawdź internet i spróbuj ponownie.',
  serverError: 'Serwer chwilowo nie odpowiada. Spróbuj ponownie za chwilę.',
} as const;

/** Formats a server wait duration in seconds into Polish seconds, minutes, or hours (up to 24 h+). */
export function formatWaitDuration(seconds: number): string {
  const remaining = Number.isFinite(seconds) ? Math.max(0, Math.ceil(seconds)) : 0;
  if (remaining <= 60) {
    return `${remaining} s`;
  }
  if (remaining < 3600) {
    const minutes = Math.floor(remaining / 60);
    const secs = remaining % 60;
    return secs === 0 ? `${minutes} min` : `${minutes} min ${secs} s`;
  }
  const totalMinutes = Math.ceil(remaining / 60);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return minutes === 0 ? `${hours} godz.` : `${hours} godz. ${minutes} min`;
}

/** Formats the cooldown notice shown when a user tries to resend a verification code too soon. */
export function resendCooldownMessage(seconds: number): string {
  const duration = formatWaitDuration(seconds);
  return `Nowy kod możesz wysłać za ${duration}${duration.endsWith('.') ? '' : '.'}`;
}

/** Formats a rate-limit notice, including the wait time when `Retry-After` is known. */
export function tooManyAttemptsMessage(
  retryAfterSeconds?: number,
  context: 'sign-in' | 'code' = 'sign-in',
): string {
  if (retryAfterSeconds !== undefined && Number.isFinite(retryAfterSeconds) && retryAfterSeconds > 0) {
    const prefix = context === 'sign-in' ? 'Za dużo prób logowania' : 'Za dużo nieudanych prób';
    const duration = formatWaitDuration(retryAfterSeconds);
    return `${prefix}. Spróbuj ponownie za ${duration}${duration.endsWith('.') ? '' : '.'}`;
  }
  return context === 'sign-in' ? AUTH_ERRORS.tooManyAttempts : AUTH_ERRORS.tooManyCodeAttempts;
}
