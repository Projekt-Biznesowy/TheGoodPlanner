import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';

import {
  CANCEL_ERROR_MESSAGE,
  cancelOutcome,
  type SendFailure,
  sendOutcome,
  splitRequests,
  syncedUser,
  waitingForStarosta,
} from '@/data/group-changes';
import type { AuthUser } from '@/services/auth-types';
import {
  type GroupChangeRequest,
  groupChangesService,
  type MyGroups,
  type SendRequestInput,
} from '@/services/group-changes';
import { useSession } from '@/state/session';

export type MyGroupStatus = 'loading' | 'ready' | 'no-groups' | 'error';

interface Loaded {
  data: MyGroups;
  requests: GroupChangeRequest[];
  /** Requests waiting for the starosta's decision; null for other roles. */
  waitingCount: number | null;
}

/**
 * Data of the Grupa tab: the student's groups, their requests and, for a starosta, the waiting count.
 * Reloads whenever the tab gains focus and copies changed groups into the session (variant A in SCRUM-62).
 */
export function useMyGroup() {
  const { user, updateUser } = useSession();
  // The load reads the latest user from a ref, so the session update below does not trigger another load.
  const userRef = useRef<AuthUser | null>(user);
  const updateUserRef = useRef(updateUser);
  const sendingRef = useRef(false);
  const cancellingRef = useRef(false);
  const userId = user?.id ?? null;

  useEffect(() => {
    userRef.current = user;
    updateUserRef.current = updateUser;
  });

  const [status, setStatus] = useState<MyGroupStatus>('loading');
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [sending, setSending] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const current = userRef.current;
    if (!current || current.id !== userId) {
      return;
    }
    setCancelError(null);
    try {
      const mine = await groupChangesService.getMyGroups(current);
      if (!mine.ok) {
        setStatus('no-groups');
        return;
      }
      const nextUser = syncedUser(current, mine.value.choice);
      if (nextUser) {
        await updateUserRef.current(nextUser);
      }
      const requests = await groupChangesService.listMyRequests(current);
      let waitingCount: number | null = null;
      if (current.role === 'starosta') {
        const all = await groupChangesService.listRequests(current);
        waitingCount = all.ok ? waitingForStarosta(all.value, current.id) : null;
      }
      setLoaded({ data: mine.value, requests, waitingCount });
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

  const send = async (input: SendRequestInput): Promise<SendFailure | null> => {
    const current = userRef.current;
    if (!current || sendingRef.current) {
      return null;
    }
    sendingRef.current = true;
    setSending(true);
    const failure = await sendOutcome(() => groupChangesService.sendRequest(current, input));
    if (!failure) {
      await load();
    }
    sendingRef.current = false;
    setSending(false);
    return failure;
  };

  const cancel = async (requestId: string): Promise<void> => {
    const current = userRef.current;
    if (!current || cancellingRef.current) {
      return;
    }
    cancellingRef.current = true;
    setCancelling(true);
    const ok = await cancelOutcome(() => groupChangesService.cancelRequest(current, requestId));
    setCancelError(ok ? null : CANCEL_ERROR_MESSAGE);
    if (ok) {
      await load();
    }
    cancellingRef.current = false;
    setCancelling(false);
  };

  const { pending, history } = splitRequests(loaded?.requests ?? []);

  return {
    status,
    data: loaded?.data ?? null,
    pending,
    history,
    waitingCount: loaded?.waitingCount ?? null,
    sending,
    cancelling,
    cancelError,
    send,
    cancel,
    reload,
  };
}
