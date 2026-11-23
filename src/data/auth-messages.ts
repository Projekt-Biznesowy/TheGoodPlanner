/**
 * Shown when a login or onboarding request fails for a reason the screen cannot point at a field,
 * e.g. no network or data rejected by the server (SCRUM-43 review).
 */
export const REQUEST_FAILED = {
  signIn: 'Nie udało się zalogować. Spróbuj ponownie.',
  passwordReset: 'Nie udało się wysłać linku. Spróbuj ponownie.',
  signUp: 'Nie udało się założyć konta. Spróbuj ponownie.',
  saveGroups: 'Nie udało się zapisać wyboru. Spróbuj ponownie.',
} as const;
