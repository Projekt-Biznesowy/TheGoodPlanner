import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

import { authService, type AuthSession, type AuthUser, isDemoSignInAvailable, type UserRole } from '@/services/auth';
import { clearSession, loadSession, saveSession } from '@/services/session-storage';

interface SessionValue {
  session: AuthSession | null;
  user: AuthUser | null;
  role: UserRole | null;
  token: string | null;
  isLoading: boolean;
  /** Saves a session returned by sign-in or sign-up. */
  signInWithSession: (next: AuthSession) => Promise<void>;
  /** "KONTA DEMO" shortcut: opens the role's start screen with a persisted mock session. */
  signInDemo: (role: UserRole) => Promise<void>;
  /** Persists updated user details in the active session (e.g. chosen groups). */
  updateUser: (user: AuthUser) => Promise<void>;
  /** Clears the stored token and signs the user out. */
  signOut: () => Promise<void>;
}

const SessionContext = createContext<SessionValue | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<AuthSession | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const sessionRef = useRef<AuthSession | null>(null);

  useEffect(() => {
    let active = true;
    loadSession().then((stored) => {
      if (!active) {
        return;
      }
      sessionRef.current = stored;
      setSession(stored);
      setIsLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  const signInWithSession = useCallback(async (next: AuthSession) => {
    await saveSession(next);
    sessionRef.current = next;
    setSession(next);
  }, []);

  const signInDemo = useCallback(async (nextRole: UserRole) => {
    if (!isDemoSignInAvailable() || !authService.signInDemo) {
      throw new Error('Demo sign-in is unavailable');
    }
    const next = await authService.signInDemo(nextRole);
    await saveSession(next);
    sessionRef.current = next;
    setSession(next);
  }, []);

  const updateUser = useCallback(async (nextUser: AuthUser) => {
    const current = sessionRef.current;
    if (!current) {
      return;
    }
    const next: AuthSession = { token: current.token, user: nextUser };
    await saveSession(next);
    sessionRef.current = next;
    setSession(next);
  }, []);

  const signOut = useCallback(async () => {
    const currentToken = sessionRef.current?.token;
    await clearSession();
    sessionRef.current = null;
    setSession(null);
    if (currentToken) {
      // Best-effort backend revocation; offline sign-out always succeeds locally.
      void authService.signOut(currentToken).catch(() => {});
    }
  }, []);

  const value = useMemo<SessionValue>(
    () => ({
      session,
      user: session?.user ?? null,
      role: session?.user.role ?? null,
      token: session?.token ?? null,
      isLoading,
      signInWithSession,
      signInDemo,
      updateUser,
      signOut,
    }),
    [session, isLoading, signInWithSession, signInDemo, updateUser, signOut],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionValue {
  const value = useContext(SessionContext);
  if (!value) {
    throw new Error('useSession must be used inside SessionProvider');
  }
  return value;
}
