import { router } from 'expo-router';
import { createContext, type ReactNode, useContext, useMemo, useState } from 'react';

import type { AuthUser, UserRole } from '@/services/auth-types';
import { HOME, homeFor } from '@/state/home-route';

/**
 * Who is signed in to the demo: a "KONTA DEMO" role (no account behind it)
 * or a user signed in through the mock auth service.
 * SCRUM-44 replaces this file with the real session.
 */
export type DemoRole = UserRole;

interface DemoRoleValue {
  role: DemoRole | null;
  /** Account signed in with e-mail and password; null for the "KONTA DEMO" shortcuts. */
  user: AuthUser | null;
  /** "KONTA DEMO" shortcut: opens the role's start screen without an account. */
  signIn: (role: DemoRole) => void;
  /** Signed in or signed up through the auth service. */
  signInAs: (user: AuthUser) => void;
  /** Keeps the session in step after a change on the account (e.g. chosen groups). */
  updateUser: (user: AuthUser) => void;
  signOut: () => void;
}

const DemoRoleContext = createContext<DemoRoleValue | null>(null);

export function DemoRoleProvider({ children }: { children: ReactNode }) {
  const [role, setRole] = useState<DemoRole | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);

  const value = useMemo<DemoRoleValue>(
    () => ({
      role,
      user,
      signIn: (next) => {
        setRole(next);
        setUser(null);
        router.replace(HOME[next]);
      },
      signInAs: (next) => {
        setRole(next.role);
        setUser(next);
        router.replace(homeFor(next));
      },
      updateUser: (next) => {
        setUser(next);
      },
      signOut: () => {
        setRole(null);
        setUser(null);
        router.replace('/');
      },
    }),
    [role, user],
  );

  return <DemoRoleContext.Provider value={value}>{children}</DemoRoleContext.Provider>;
}

export function useDemoRole(): DemoRoleValue {
  const value = useContext(DemoRoleContext);
  if (!value) {
    throw new Error('useDemoRole must be used inside DemoRoleProvider');
  }
  return value;
}
