import { describe, expect, test } from '@jest/globals';

import { CODE_TTL_SECONDS, MAX_PASSWORD_LENGTH, RESEND_COOLDOWN_SECONDS } from '@/data/auth-rules';
import { INITIAL_CHOICE } from '@/data/groups';
import { MOCK_ACCOUNTS } from '@/data/mock-accounts';
import { isDemoSignInAvailable, isMockAuth } from '@/services/auth';
import { createAuthMock, MOCK_VERIFICATION_CODE } from '@/services/auth-mock';
import type { AuthService } from '@/services/auth-types';

const student = MOCK_ACCOUNTS.find((a) => a.role === 'student')!;
const starosta = MOCK_ACCOUNTS.find((a) => a.role === 'starosta')!;
const fresh = () => createAuthMock({ delayMs: 0 });

const newStudent = {
  name: 'Jan Kowalski',
  email: 'jan.k@student.pk.edu.pl',
  password: 'dziesiec10',
  field: 'Informatyka, I st., rok 1',
};

function createControlledMock() {
  let currentTimeMs = 1_700_000_000_000;
  const service = createAuthMock({
    delayMs: 0,
    now: () => currentTimeMs,
    codeGenerator: ({ sequence }) => String(100000 + sequence),
  });
  return {
    service,
    advanceSeconds(seconds: number) {
      currentTimeMs += seconds * 1000;
    },
  };
}

describe('signIn', () => {
  test('the test student signs in with a token and the user has no password', async () => {
    const result = await fresh().signIn(student.email, student.password);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.session.token).toBeTruthy();
      expect(result.session.user.email).toBe(student.email);
      expect(result.session.user.role).toBe('student');
      expect(result.session.user.groups).toBeNull();
      expect('password' in result.session.user).toBe(false);
    }
  });

  test('the starosta account signs in with starosta role and groups', async () => {
    const result = await fresh().signIn(starosta.email, starosta.password);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.session.token).toBeTruthy();
      expect(result.session.user.role).toBe('starosta');
      expect(result.session.user.groups).toEqual(INITIAL_CHOICE);
    }
  });

  test('spaces and capitals in the e-mail still sign in', async () => {
    const result = await fresh().signIn(`  ${student.email.toUpperCase()} `, student.password);
    expect(result.ok).toBe(true);
  });

  test('empty email or password returns invalid-input', async () => {
    const service = fresh();
    expect(await service.signIn('   ', student.password)).toEqual({ ok: false, error: 'invalid-input' });
    expect(await service.signIn(student.email, '')).toEqual({ ok: false, error: 'invalid-input' });
  });

  test('a wrong password and an unknown e-mail give the same error', async () => {
    const service = fresh();
    expect(await service.signIn(student.email, 'zle-haslo-123')).toEqual({ ok: false, error: 'invalid-credentials' });
    expect(await service.signIn('nikt@student.pk.edu.pl', student.password)).toEqual({
      ok: false,
      error: 'invalid-credentials',
    });
  });

  test('an unverified account with the right password receives unverified and no session', async () => {
    const service = fresh();
    await service.signUp(newStudent);
    expect(await service.signIn(newStudent.email, newStudent.password)).toEqual({ ok: false, error: 'unverified' });
    expect(await service.signIn(newStudent.email, 'wrong-password')).toEqual({
      ok: false,
      error: 'invalid-credentials',
    });
  });
});

describe('signInDemo and backend gate', () => {
  test('returns a session with a token for all four roles and gives the demo student initial groups', async () => {
    const service = fresh();
    const studentSession = await service.signInDemo!('student');
    expect(studentSession.token).toBeTruthy();
    expect(studentSession.user.role).toBe('student');
    expect(studentSession.user.groups).toEqual(INITIAL_CHOICE);
    expect(await service.getCurrentUser(studentSession.token)).toEqual({ ok: true, user: studentSession.user });

    const starostaSession = await service.signInDemo!('starosta');
    expect(starostaSession.token).toBeTruthy();
    expect(starostaSession.user.role).toBe('starosta');

    const lecturerSession = await service.signInDemo!('lecturer');
    expect(lecturerSession.token).toBeTruthy();
    expect(lecturerSession.user.role).toBe('lecturer');

    const adminSession = await service.signInDemo!('admin');
    expect(adminSession.token).toBeTruthy();
    expect(adminSession.user.role).toBe('admin');
  });

  test('isMockAuth and isDemoSignInAvailable disable demo sign-in when EXPO_PUBLIC_API_URL is set or signInDemo is absent', () => {
    const previousApiUrl = process.env.EXPO_PUBLIC_API_URL;
    try {
      delete process.env.EXPO_PUBLIC_API_URL;
      expect(isMockAuth()).toBe(true);
      expect(isDemoSignInAvailable()).toBe(true);

      process.env.EXPO_PUBLIC_API_URL = 'https://api.example.pk.edu.pl';
      expect(isMockAuth()).toBe(false);
      expect(isDemoSignInAvailable()).toBe(false);

      expect(isMockAuth('   ')).toBe(true);
      const backendLikeService: AuthService = {
        ...fresh(),
        signInDemo: undefined,
      };
      expect(isDemoSignInAvailable(backendLikeService, '')).toBe(false);
    } finally {
      if (previousApiUrl === undefined) {
        delete process.env.EXPO_PUBLIC_API_URL;
      } else {
        process.env.EXPO_PUBLIC_API_URL = previousApiUrl;
      }
    }
  });
});

describe('signUp', () => {
  test('an address outside the university domain returns unsupported-domain', async () => {
    expect(await fresh().signUp({ ...newStudent, email: 'jan@gmail.com' })).toEqual({
      ok: false,
      error: 'unsupported-domain',
    });
    expect(await fresh().signUp({ ...newStudent, email: 'jan@pk.edu.pl.evil.com' })).toEqual({
      ok: false,
      error: 'unsupported-domain',
    });
  });

  test('invalid name, malformed email, or out-of-range password returns invalid-input', async () => {
    const service = fresh();
    expect(await service.signUp({ ...newStudent, name: '   ' })).toEqual({ ok: false, error: 'invalid-input' });
    expect(await service.signUp({ ...newStudent, email: 'not-an-email' })).toEqual({
      ok: false,
      error: 'invalid-input',
    });
    expect(await service.signUp({ ...newStudent, password: 'short' })).toEqual({ ok: false, error: 'invalid-input' });
    expect(await service.signUp({ ...newStudent, password: 'a'.repeat(MAX_PASSWORD_LENGTH + 1) })).toEqual({
      ok: false,
      error: 'invalid-input',
    });
  });

  test('an existing e-mail is refused and the account is not overwritten', async () => {
    const service = fresh();
    const result = await service.signUp({ ...newStudent, email: ` ${student.email.toUpperCase()}` });
    expect(result).toEqual({ ok: false, error: 'email-taken' });
    expect((await service.signIn(student.email, student.password)).ok).toBe(true);
  });

  test('student.pk.edu.pl and doktorant.pk.edu.pl get student role while pk.edu.pl gets lecturer with pending verification', async () => {
    const service = fresh();

    const studentResult = await service.signUp({ ...newStudent, email: '  Jan.K@Student.PK.edu.pl ' });
    expect(studentResult).toEqual({
      ok: true,
      status: 'pending-verification',
      email: 'jan.k@student.pk.edu.pl',
      role: 'student',
      expiresInSeconds: CODE_TTL_SECONDS,
      resendAfterSeconds: RESEND_COOLDOWN_SECONDS,
    });
    expect('session' in studentResult).toBe(false);

    const doktorantResult = await service.signUp({
      ...newStudent,
      email: 'doktorant@doktorant.pk.edu.pl',
    });
    expect(doktorantResult).toEqual({
      ok: true,
      status: 'pending-verification',
      email: 'doktorant@doktorant.pk.edu.pl',
      role: 'student',
      expiresInSeconds: CODE_TTL_SECONDS,
      resendAfterSeconds: RESEND_COOLDOWN_SECONDS,
    });

    const lecturerResult = await service.signUp({
      ...newStudent,
      email: 'prowadzacy@pk.edu.pl',
    });
    expect(lecturerResult).toEqual({
      ok: true,
      status: 'pending-verification',
      email: 'prowadzacy@pk.edu.pl',
      role: 'lecturer',
      expiresInSeconds: CODE_TTL_SECONDS,
      resendAfterSeconds: RESEND_COOLDOWN_SECONDS,
    });

    const verifiedLecturer = await service.verifyEmail({
      email: 'prowadzacy@pk.edu.pl',
      code: MOCK_VERIFICATION_CODE,
      password: newStudent.password,
    });
    expect(verifiedLecturer.ok).toBe(true);
    if (verifiedLecturer.ok) {
      expect(verifiedLecturer.session.user.role).toBe('lecturer');
      expect(verifiedLecturer.session.user.field).toBeNull();
    }
  });
});

describe('verifyEmail and resendCode', () => {
  test('correct 6-digit code verifies the account, issues a session, and allows subsequent sign-in', async () => {
    const service = fresh();
    await service.signUp({ ...newStudent, email: 'doktorant@doktorant.pk.edu.pl' });

    const verified = await service.verifyEmail({
      email: ' DOKTORANT@DOKTORANT.PK.EDU.PL ',
      code: ' 123-456 ',
      password: newStudent.password,
    });
    expect(verified.ok).toBe(true);
    if (verified.ok) {
      expect(verified.session.token).toBeTruthy();
      expect(verified.session.user.role).toBe('student');
      expect(verified.session.user.field).toBe('Informatyka, I st., rok 1');
      expect(verified.session.user.groups).toBeNull();
    }

    const signedIn = await service.signIn('doktorant@doktorant.pk.edu.pl', newStudent.password);
    expect(signedIn.ok).toBe(true);

    expect(
      await service.verifyEmail({
        email: 'doktorant@doktorant.pk.edu.pl',
        code: MOCK_VERIFICATION_CODE,
        password: newStudent.password,
      }),
    ).toEqual({ ok: false, error: 'invalid-code' });
  });

  test('malformed code, email, or missing password returns invalid-input without consuming verification attempts', async () => {
    const service = fresh();
    await service.signUp(newStudent);

    expect(await service.verifyEmail({ email: newStudent.email, code: '123', password: newStudent.password })).toEqual({
      ok: false,
      error: 'invalid-input',
    });
    expect(
      await service.verifyEmail({ email: 'bad-email', code: MOCK_VERIFICATION_CODE, password: newStudent.password }),
    ).toEqual({
      ok: false,
      error: 'invalid-input',
    });
    expect(await service.verifyEmail({ email: newStudent.email, code: MOCK_VERIFICATION_CODE })).toEqual({
      ok: false,
      error: 'invalid-input',
    });
    expect(await service.verifyEmail({ email: newStudent.email, code: MOCK_VERIFICATION_CODE, password: '' })).toEqual({
      ok: false,
      error: 'invalid-input',
    });

    expect(
      (await service.verifyEmail({ email: newStudent.email, code: MOCK_VERIFICATION_CODE, password: newStudent.password }))
        .ok,
    ).toBe(true);
  });

  test('wrong password on verifyEmail returns invalid-code without consuming code attempts or revealing expiry', async () => {
    const { service, advanceSeconds } = createControlledMock();
    await service.signUp(newStudent);

    for (let attempt = 0; attempt < 6; attempt++) {
      expect(
        await service.verifyEmail({ email: newStudent.email, code: '100001', password: 'wrong-password' }),
      ).toEqual({ ok: false, error: 'invalid-code' });
    }

    expect(
      (await service.verifyEmail({ email: newStudent.email, code: '100001', password: newStudent.password })).ok,
    ).toBe(true);

    const secondEmail = 'drugi@student.pk.edu.pl';
    await service.signUp({ ...newStudent, email: secondEmail });
    advanceSeconds(CODE_TTL_SECONDS);
    expect(
      await service.verifyEmail({ email: secondEmail, code: '100002', password: 'wrong-password' }),
    ).toEqual({ ok: false, error: 'invalid-code' });
    expect(
      await service.verifyEmail({ email: secondEmail, code: '100002', password: newStudent.password }),
    ).toEqual({ ok: false, error: 'code-expired' });
  });

  test('five wrong verification codes lock further attempts with code-blocked until resendCode issues a new code', async () => {
    const { service, advanceSeconds } = createControlledMock();
    await service.signUp(newStudent);

    for (let attempt = 0; attempt < 4; attempt++) {
      expect(
        await service.verifyEmail({ email: newStudent.email, code: '999999', password: newStudent.password }),
      ).toEqual({
        ok: false,
        error: 'invalid-code',
      });
    }

    expect(
      await service.verifyEmail({ email: newStudent.email, code: '999999', password: newStudent.password }),
    ).toEqual({
      ok: false,
      error: 'code-blocked',
    });
    expect(
      await service.verifyEmail({ email: newStudent.email, code: '100001', password: newStudent.password }),
    ).toEqual({
      ok: false,
      error: 'code-blocked',
    });

    advanceSeconds(RESEND_COOLDOWN_SECONDS);
    expect((await service.resendCode({ email: newStudent.email, purpose: 'email-verify' })).ok).toBe(true);
    expect(
      await service.verifyEmail({ email: newStudent.email, code: '100001', password: newStudent.password }),
    ).toEqual({
      ok: false,
      error: 'invalid-code',
    });
    expect(
      (await service.verifyEmail({ email: newStudent.email, code: '100002', password: newStudent.password })).ok,
    ).toBe(true);
  });

  test('verification code expires after 15 minutes and resendCode respects the 60-second cooldown', async () => {
    const { service, advanceSeconds } = createControlledMock();
    await service.signUp(newStudent);

    advanceSeconds(20);
    const tooSoon = await service.resendCode({ email: newStudent.email, purpose: 'email-verify' });
    expect(tooSoon).toEqual({
      ok: false,
      error: 'resend-cooldown',
      retryAfterSeconds: RESEND_COOLDOWN_SECONDS - 20,
    });

    advanceSeconds(CODE_TTL_SECONDS - 20);
    expect(
      await service.verifyEmail({ email: newStudent.email, code: '100001', password: newStudent.password }),
    ).toEqual({
      ok: false,
      error: 'code-expired',
    });

    const resent = await service.resendCode({ email: newStudent.email, purpose: 'email-verify' });
    expect(resent).toEqual({
      ok: true,
      email: newStudent.email,
      expiresInSeconds: CODE_TTL_SECONDS,
      resendAfterSeconds: RESEND_COOLDOWN_SECONDS,
    });
    expect(
      (await service.verifyEmail({ email: newStudent.email, code: '100002', password: newStudent.password })).ok,
    ).toBe(true);
  });

  test('repeated signUp within cooldown returns resend-cooldown before email-taken', async () => {
    const { service, advanceSeconds } = createControlledMock();
    expect((await service.signUp(newStudent)).ok).toBe(true);

    advanceSeconds(15);
    expect(await service.signUp(newStudent)).toEqual({
      ok: false,
      error: 'resend-cooldown',
      retryAfterSeconds: RESEND_COOLDOWN_SECONDS - 15,
    });

    advanceSeconds(RESEND_COOLDOWN_SECONDS - 15);
    expect(await service.signUp(newStudent)).toEqual({
      ok: false,
      error: 'email-taken',
    });
  });
});

describe('requestPasswordReset and confirmPasswordReset', () => {
  test('password reset confirmation changes the password, revokes active tokens, and consumes the code', async () => {
    const { service } = createControlledMock();
    const initialSignIn = await service.signIn(student.email, student.password);
    if (!initialSignIn.ok) throw new Error('sign-in failed');

    expect(await service.getCurrentUser(initialSignIn.session.token)).toEqual({
      ok: true,
      user: initialSignIn.session.user,
    });

    const requested = await service.requestPasswordReset(` ${student.email.toUpperCase()} `);
    expect(requested).toEqual({
      ok: true,
      email: student.email,
      expiresInSeconds: CODE_TTL_SECONDS,
      resendAfterSeconds: RESEND_COOLDOWN_SECONDS,
    });

    const confirmed = await service.confirmPasswordReset({
      email: student.email,
      code: '100001',
      newPassword: 'nowe-haslo-10',
    });
    expect(confirmed).toEqual({ ok: true });

    expect(await service.getCurrentUser(initialSignIn.session.token)).toEqual({
      ok: false,
      error: 'unauthorized',
    });
    expect(await service.signIn(student.email, student.password)).toEqual({
      ok: false,
      error: 'invalid-credentials',
    });
    expect((await service.signIn(student.email, 'nowe-haslo-10')).ok).toBe(true);
    expect(
      await service.confirmPasswordReset({
        email: student.email,
        code: '100001',
        newPassword: 'jeszcze-nowsze-10',
      }),
    ).toEqual({ ok: false, error: 'invalid-code' });
  });

  test('password reset enforces input validation, resend cooldown, 15-minute expiry, and 5-attempt lockout', async () => {
    const { service, advanceSeconds } = createControlledMock();
    expect(await service.requestPasswordReset('bad')).toEqual({ ok: false, error: 'invalid-input' });
    expect((await service.requestPasswordReset('nieznany@student.pk.edu.pl')).ok).toBe(true);
    expect(await service.requestPasswordReset('nieznany@student.pk.edu.pl')).toEqual({
      ok: false,
      error: 'resend-cooldown',
      retryAfterSeconds: RESEND_COOLDOWN_SECONDS,
    });
    expect(await service.resendCode({ email: 'nieznany2@student.pk.edu.pl', purpose: 'email-verify' })).toEqual({
      ok: true,
      email: 'nieznany2@student.pk.edu.pl',
      expiresInSeconds: CODE_TTL_SECONDS,
      resendAfterSeconds: RESEND_COOLDOWN_SECONDS,
    });
    expect(await service.resendCode({ email: 'nieznany2@student.pk.edu.pl', purpose: 'email-verify' })).toEqual({
      ok: false,
      error: 'resend-cooldown',
      retryAfterSeconds: RESEND_COOLDOWN_SECONDS,
    });

    await service.requestPasswordReset(student.email);
    expect(await service.requestPasswordReset(student.email)).toEqual({
      ok: false,
      error: 'resend-cooldown',
      retryAfterSeconds: RESEND_COOLDOWN_SECONDS,
    });

    expect(
      await service.confirmPasswordReset({ email: student.email, code: '123', newPassword: 'nowe-haslo-10' }),
    ).toEqual({ ok: false, error: 'invalid-input' });
    expect(
      await service.confirmPasswordReset({ email: student.email, code: '100001', newPassword: 'short' }),
    ).toEqual({ ok: false, error: 'invalid-input' });

    for (let attempt = 0; attempt < 4; attempt++) {
      expect(
        await service.confirmPasswordReset({ email: student.email, code: '999999', newPassword: 'nowe-haslo-10' }),
      ).toEqual({ ok: false, error: 'invalid-code' });
    }
    expect(
      await service.confirmPasswordReset({ email: student.email, code: '999999', newPassword: 'nowe-haslo-10' }),
    ).toEqual({ ok: false, error: 'code-blocked' });

    advanceSeconds(RESEND_COOLDOWN_SECONDS);
    await service.resendCode({ email: student.email, purpose: 'password-reset' });
    advanceSeconds(CODE_TTL_SECONDS);
    expect(
      await service.confirmPasswordReset({ email: student.email, code: '100002', newPassword: 'nowe-haslo-10' }),
    ).toEqual({ ok: false, error: 'code-expired' });
  });
});

describe('getCurrentUser, saveGroupChoice, and signOut', () => {
  test('the chosen groups come back on getCurrentUser and on the next sign-in', async () => {
    const service = fresh();
    const signedIn = await service.signIn(student.email, student.password);
    if (!signedIn.ok) throw new Error('sign-in failed');

    const saved = await service.saveGroupChoice(signedIn.session.user.id, INITIAL_CHOICE);
    expect(saved.groups).toEqual(INITIAL_CHOICE);
    expect(await service.getCurrentUser(signedIn.session.token)).toEqual({ ok: true, user: saved });

    const again = await service.signIn(student.email, student.password);
    expect(again.ok && again.session.user.groups).toEqual(INITIAL_CHOICE);
  });

  test('groups picked from the plan are kept as a copy and the picked cohort becomes the field', async () => {
    const service = fresh();
    const signedIn = await service.signIn(student.email, student.password);
    if (!signedIn.ok) throw new Error('sign-in failed');

    const choice = {
  field: 'Informatyka, I st. sem. 1',
  deanGroup: 'GL3',
  lab: 'GL3',
  exercise: 'C2',
  plan: {
    cohortId: 'inf-zima-2026-2027:i-st-sem-1',
    groups: [
      { code: 'GL3', kind: 'lab' as const, label: 'GL3' },
      { code: 'C2', kind: 'exercise' as const, label: 'C2 (GL3+GL4)' },
      { code: 'J1', kind: 'language' as const, label: 'grupa językowa J1 (mieszana)' },
    ],
  },
};
    const saved = await service.saveGroupChoice(signedIn.session.user.id, choice);
    expect(saved.groups).toEqual(choice);
    expect(saved.field).toBe('Informatyka, I st. sem. 1');

    choice.plan.groups.pop();
    const current = await service.getCurrentUser(signedIn.session.token);
    expect(current.ok && current.user.groups?.plan?.groups).toHaveLength(3);
  });

  test('unknown tokens return unauthorized and signOut revokes the session token', async () => {
    const service = fresh();
    expect(await service.getCurrentUser('')).toEqual({ ok: false, error: 'unauthorized' });
    expect(await service.getCurrentUser('unknown-token')).toEqual({ ok: false, error: 'unauthorized' });

    const signedIn = await service.signIn(student.email, student.password);
    if (!signedIn.ok) throw new Error('sign-in failed');

    expect(await service.signOut('')).toEqual({ ok: false, error: 'unauthorized' });
    expect(await service.signOut('unknown-token')).toEqual({ ok: false, error: 'unauthorized' });
    expect(await service.signOut(signedIn.session.token)).toEqual({ ok: true });
    expect(await service.signOut(signedIn.session.token)).toEqual({ ok: false, error: 'unauthorized' });
    expect(await service.getCurrentUser(signedIn.session.token)).toEqual({ ok: false, error: 'unauthorized' });
  });

  test('seeded verified account tokens survive a mock reload while signOut and password reset still revoke them', async () => {
    const firstRuntime = fresh();
    const signedIn = await firstRuntime.signIn(student.email, student.password);
    if (!signedIn.ok) throw new Error('sign-in failed');
    const demoSession = await firstRuntime.signInDemo!('student');

    const reloadedRuntime = fresh();
    expect(await reloadedRuntime.getCurrentUser(signedIn.session.token)).toEqual({
      ok: true,
      user: signedIn.session.user,
    });
    expect(await reloadedRuntime.getCurrentUser(demoSession.token)).toEqual({
      ok: true,
      user: demoSession.user,
    });

    expect(await reloadedRuntime.signOut(demoSession.token)).toEqual({ ok: true });
    expect(await reloadedRuntime.signOut(demoSession.token)).toEqual({ ok: false, error: 'unauthorized' });
    expect(await reloadedRuntime.getCurrentUser(demoSession.token)).toEqual({ ok: false, error: 'unauthorized' });

    await reloadedRuntime.requestPasswordReset(student.email);
    await reloadedRuntime.confirmPasswordReset({
      email: student.email,
      code: MOCK_VERIFICATION_CODE,
      newPassword: 'nowe-haslo-10',
    });
    expect(await reloadedRuntime.getCurrentUser(signedIn.session.token)).toEqual({
      ok: false,
      error: 'unauthorized',
    });
  });

  test('confirmPasswordReset verifies an unverified account and invalidates its email-verify code', async () => {
    const { service } = createControlledMock();
    await service.signUp(newStudent);
    await service.requestPasswordReset(newStudent.email);

    expect(
      await service.confirmPasswordReset({
        email: newStudent.email,
        code: '100002',
        newPassword: 'odzyskane-10',
      }),
    ).toEqual({ ok: true });

    expect(
      await service.verifyEmail({
        email: newStudent.email,
        code: '100001',
        password: 'odzyskane-10',
      }),
    ).toEqual({ ok: false, error: 'invalid-code' });
    expect((await service.signIn(newStudent.email, 'odzyskane-10')).ok).toBe(true);
  });

  test('an unknown user id is an error on saveGroupChoice', async () => {
    await expect(fresh().saveGroupChoice('u-nobody', INITIAL_CHOICE)).rejects.toThrow();
  });
});

test('two instances do not share accounts, codes, or active tokens', async () => {
  const first = fresh();
  const second = fresh();
  await first.signUp(newStudent);
  const verified = await first.verifyEmail({
    email: newStudent.email,
    code: MOCK_VERIFICATION_CODE,
    password: newStudent.password,
  });
  expect(verified.ok).toBe(true);
  if (verified.ok) {
    expect(await second.getCurrentUser(verified.session.token)).toEqual({ ok: false, error: 'unauthorized' });
  }
  expect((await second.signIn(newStudent.email, newStudent.password)).ok).toBe(false);
});
