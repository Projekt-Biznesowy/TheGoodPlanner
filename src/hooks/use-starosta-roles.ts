import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';

import { assignErrorMessage } from '@/data/role-assignments';
import type { AuthUser } from '@/services/auth-types';
import { roleAssignmentsService, type StarostaRow } from '@/services/role-assignments';
import { useSession } from '@/state/session';

export type StarostaRolesStatus = 'loading' | 'ready' | 'error';

/** The admin panel's starosta list (SCRUM-75): read on focus, grant and revoke with a double-tap lock. */
export function useStarostaRoles() {
  const { user } = useSession();
  const userRef = useRef<AuthUser | null>(user);
  const busyRef = useRef(false);
  const userId = user?.id ?? null;

  useEffect(() => {
    userRef.current = user;
  });

  const [status, setStatus] = useState<StarostaRolesStatus>('loading');
  const [rows, setRows] = useState<StarostaRow[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busyGroup, setBusyGroup] = useState<string | null>(null);

  const load = useCallback(async () => {
    const current = userRef.current;
    if (!current || current.id !== userId) {
      return;
    }
    try {
      const result = await roleAssignmentsService.listStarostas(current);
      if (!result.ok) {
        setStatus('error');
        return;
      }
      setRows(result.value);
      setStatus('ready');
    } catch {
      setStatus('error');
    }
  }, [userId]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const reload = () => {
    setStatus('loading');
    void load();
  };

  /** Runs one action on a group; returns true when it succeeded. */
  const run = async (deanGroup: string, action: (admin: AuthUser) => ReturnType<typeof roleAssignmentsService.revoke>) => {
    const current = userRef.current;
    if (!current || busyRef.current) {
      return false;
    }
    busyRef.current = true;
    setBusyGroup(deanGroup);
    let message: string | null = null;
    try {
      const result = await action(current);
      if (!result.ok) {
        message = assignErrorMessage(result, deanGroup);
      }
    } catch {
      message = assignErrorMessage({ error: 'network' }, deanGroup);
    }
    setErrors((all) => {
      const rest = Object.fromEntries(Object.entries(all).filter(([key]) => key !== deanGroup));
      return message ? { ...rest, [deanGroup]: message } : rest;
    });
    await load();
    busyRef.current = false;
    setBusyGroup(null);
    return message === null;
  };

  const assign = (deanGroup: string, email: string) =>
    run(deanGroup, (admin) => roleAssignmentsService.assign(admin, { deanGroup, email }));

  const revoke = (deanGroup: string) => run(deanGroup, (admin) => roleAssignmentsService.revoke(admin, deanGroup));

  const clearError = (deanGroup: string) =>
    setErrors((all) => Object.fromEntries(Object.entries(all).filter(([key]) => key !== deanGroup)));

  return { status, rows, errors, busyGroup, assign, revoke, clearError, reload };
}
