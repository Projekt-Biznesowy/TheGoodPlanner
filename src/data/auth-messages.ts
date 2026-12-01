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
  resendCooldown: 'Odczekaj chwilę przed wysłaniem kolejnego kodu.',
  sessionExpired: 'Twoja sesja wygasła. Zaloguj się ponownie.',
  invalidInput: 'Sprawdź poprawność wpisanych danych.',
} as const;

/** Formats the cooldown notice shown when a user tries to resend a verification code too soon. */
export function resendCooldownMessage(seconds: number): string {
  const remaining = Math.max(0, Math.ceil(seconds));
  return `Nowy kod możesz wysłać za ${remaining} s.`;
}
