import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

import { useNetworkStatus } from '@/hooks/use-network-status';
import { authService, type AuthSession, type AuthUser, isDemoSignInAvailable, type UserRole } from '@/services/auth';
import { clearSession, loadSession, saveSession } from '@/services/session-storage';
import {
  connectivityPhaseFor,
  createSessionLifecycle,
  type SessionLifecycle,
  type SessionSnapshot,
} from '@/state/session-lifecycle';

interface SessionValue {
  session: AuthSession | null;
  user: AuthUser | null;
  role: UserRole | null;
  token: string | null;
  isLoading: boolean;
  demoSignInAvailable: boolean;
  sessionExpired: boolean;
  /** Saves a session returned by sign-in or e-mail verification. */
  signInWithSession: (next: AuthSession) => Promise<void>;
  /** "KONTA DEMO" shortcut: opens the role's start screen with a persisted mock session. */
  signInDemo: (role: UserRole) => Promise<void>;
  /** Persists updated user details in the active session (e.g. chosen groups). */
  updateUser: (user: AuthUser) => Promise<void>;
  /** Clears the stored token and signs the user out. */
  signOut: () => Promise<void>;
  /** Signs out safely on 401 / unauthorized while keeping the stored plan on the device. */
  handleUnauthorized: (expectedToken?: string) => Promise<void>;
  /** Dismisses the one-shot session-expired notice. */
  clearSessionExpired: () => void;
}

const SessionContext = createContext<SessionValue | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const network = useNetworkStatus();
  const [snapshot, setSnapshot] = useState<SessionSnapshot>({
    session: null,
    isLoading: true,
    sessionExpired: false,
  });
  const lifecycleRef = useRef<SessionLifecycle | null>(null);

  useEffect(() => {
    const demoSignIn = authService.signInDemo;
    const lifecycle = createSessionLifecycle({
      loadSession,
      saveSession,
      clearSession,
      getCurrentUser: (token) => authService.getCurrentUser(token),
      revokeSession: (token) => authService.signOut(token),
      signInDemo: demoSignIn ? (nextRole) => demoSignIn(nextRole) : undefined,
      isDemoAvailable: isDemoSignInAvailable,
      onSnapshot: setSnapshot,
    });
    lifecycleRef.current = lifecycle;
    void lifecycle.start();
    return () => {
      lifecycle.dispose();
      lifecycleRef.current = null;
    };
  }, []);

  const connectivityPhase = connectivityPhaseFor(network);

  useEffect(() => {
    lifecycleRef.current?.setConnectivityPhase(connectivityPhase);
  }, [connectivityPhase]);

  const signInWithSession = useCallback(async (next: AuthSession) => {
    await lifecycleRef.current?.signInWithSession(next);
  }, []);

  const signInDemo = useCallback(async (nextRole: UserRole) => {
    await lifecycleRef.current?.signInDemo(nextRole);
  }, []);

  const updateUser = useCallback(async (nextUser: AuthUser) => {
    await lifecycleRef.current?.updateUser(nextUser);
  }, []);

  const signOut = useCallback(async () => {
    await lifecycleRef.current?.signOut();
  }, []);

  const handleUnauthorized = useCallback(async (expectedToken?: string) => {
    await lifecycleRef.current?.handleUnauthorized(expectedToken);
  }, []);

  const clearSessionExpired = useCallback(() => {
    lifecycleRef.current?.clearSessionExpired();
  }, []);

  const demoSignInAvailable = isDemoSignInAvailable();

  const value = useMemo<SessionValue>(
    () => ({
      session: snapshot.session,
      user: snapshot.session?.user ?? null,
      role: snapshot.session?.user.role ?? null,
      token: snapshot.session?.token ?? null,
      isLoading: snapshot.isLoading,
      demoSignInAvailable,
      sessionExpired: snapshot.sessionExpired,
      signInWithSession,
      signInDemo,
      updateUser,
      signOut,
      handleUnauthorized,
      clearSessionExpired,
    }),
    [
      snapshot,
      demoSignInAvailable,
      signInWithSession,
      signInDemo,
      updateUser,
      signOut,
      handleUnauthorized,
      clearSessionExpired,
    ],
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
