import { router } from 'expo-router';
import { createContext, type ReactNode, useContext, useMemo, useState } from 'react';

/**
 * Demo role chosen on the start screen ("KONTA DEMO").
 * This is the only place that SCRUM-44 replaces with the real session.
 */
export type DemoRole = 'student' | 'prowadzacy' | 'admin';

const HOME: Record<DemoRole, '/plan' | '/prowadzacy' | '/admin'> = {
  student: '/plan',
  prowadzacy: '/prowadzacy',
  admin: '/admin',
};

interface DemoRoleValue {
  role: DemoRole | null;
  signIn: (role: DemoRole) => void;
  signOut: () => void;
}

const DemoRoleContext = createContext<DemoRoleValue | null>(null);

export function DemoRoleProvider({ children }: { children: ReactNode }) {
  const [role, setRole] = useState<DemoRole | null>(null);

  const value = useMemo<DemoRoleValue>(
    () => ({
      role,
      signIn: (next) => {
        setRole(next);
        router.replace(HOME[next]);
      },
      signOut: () => {
        setRole(null);
        router.replace('/');
      },
    }),
    [role],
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
