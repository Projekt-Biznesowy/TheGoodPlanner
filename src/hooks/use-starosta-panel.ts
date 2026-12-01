import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';

import {
  decisionErrorMessage,
  keepsCardAfter,
  moveErrorMessage,
  nextErrors,
  type PanelFailure,
  reloadsAfter,
  pendingCount,
  shownRequests,
  subgroupSeats,
  type SubgroupSeats,
} from '@/data/starosta-panel';
import type { AuthUser } from '@/services/auth-types';
import { type GroupChangeRequest, groupChangesService, type GroupMember } from '@/services/group-changes';
import { useSession } from '@/state/session';

export type StarostaPanelStatus = 'loading' | 'ready' | 'error' | 'not-starosta';

interface Loaded {
  requests: GroupChangeRequest[];
  members: GroupMember[];
  seats: SubgroupSeats;
  /** When the data was read; the request times are relative to it. */
  loadedAt: Date;
}

/**
 * Data and actions of the starosta panel (SCRUM-72): the group's requests, members and subgroup seats.
 * Reloads whenever the screen gains focus; decisions of the current visit stay on screen with their status.
 */
export function useStarostaPanel() {
  const { user } = useSession();
  // The actions read the latest user from a ref, as in `useMyGroup`.
  const userRef = useRef<AuthUser | null>(user);
  const busyRef = useRef(false);
  const userId = user?.id ?? null;

  useEffect(() => {
    userRef.current = user;
  });

  const [status, setStatus] = useState<StarostaPanelStatus>('loading');
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [decidedIds, setDecidedIds] = useState<string[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    const current = userRef.current;
    if (!current || current.id !== userId) {
      return;
    }
    if (current.role !== 'starosta' || !current.groups) {
      setStatus('not-starosta');
      return;
    }
    try {
      const [requests, members, mine] = await Promise.all([
        groupChangesService.listRequests(current),
        groupChangesService.listMembers(current),
        groupChangesService.getMyGroups(current),
      ]);
      if (!requests.ok || !members.ok || !mine.ok) {
        setStatus(!requests.ok && requests.error === 'not-allowed' ? 'not-starosta' : 'error');
        return;
      }
      setLoaded({
        requests: requests.value,
        members: members.value,
        seats: subgroupSeats(mine.value),
        loadedAt: new Date(),
      });
      setStatus('ready');
    } catch {
      setStatus('error');
    }
  }, [userId]);

  useFocusEffect(
    useCallback(() => {
      // A new visit shows only the requests still waiting.
      setDecidedIds([]);
      setErrors({});
      void load();
    }, [load]),
  );

  const reload = () => {
    setStatus('loading');
    void load();
  };

  const decide = async (requestId: string, decision: 'approve' | 'reject'): Promise<void> => {
    const current = userRef.current;
    if (!current || busyRef.current) {
      return;
    }
    const toGroup = loaded?.requests.find((request) => request.id === requestId)?.toGroup ?? '';
    busyRef.current = true;
    setBusyId(requestId);
    let failure: PanelFailure | null = null;
    try {
      const result =
        decision === 'approve'
          ? await groupChangesService.approve(current, requestId)
          : await groupChangesService.reject(current, requestId);
      if (result.ok) {
        setDecidedIds((ids) => [...ids, requestId]);
      } else {
        failure = result.error;
      }
    } catch {
      failure = 'network';
    }
    try {
      setErrors((all) => nextErrors(all, requestId, failure ? decisionErrorMessage(failure, toGroup) : null));
      if (failure && keepsCardAfter(failure)) {
        setDecidedIds((ids) => [...ids, requestId]);
      }
      if (!failure || reloadsAfter(failure)) {
        await load();
      }
    } finally {
      busyRef.current = false;
      setBusyId(null);
    }
  };

  const move = async (studentId: string, toGroup: string): Promise<void> => {
    const current = userRef.current;
    if (!current || busyRef.current) {
      return;
    }
    busyRef.current = true;
    setBusyId(studentId);
    let failure: PanelFailure | null = null;
    try {
      const result = await groupChangesService.moveStudent(current, { studentId, kind: 'lab', toGroup });
      if (!result.ok) {
        failure = result.error;
      }
    } catch {
      failure = 'network';
    }
    try {
      setErrors((all) => nextErrors(all, studentId, failure ? moveErrorMessage(failure, toGroup) : null));
      if (!failure || reloadsAfter(failure)) {
        await load();
      }
    } finally {
      busyRef.current = false;
      setBusyId(null);
    }
  };

  return {
    status,
    requests: loaded ? shownRequests(loaded.requests, decidedIds) : [],
    pending: loaded ? pendingCount(loaded.requests, user?.id ?? '') : 0,
    members: loaded?.members ?? [],
    seats: loaded?.seats ?? {},
    loadedAt: loaded?.loadedAt ?? null,
    deanGroup: user?.groups?.deanGroup ?? '',
    starostaId: user?.id ?? '',
    starostaName: user?.name ?? '',
    errors,
    busyId,
    decide,
    move,
    reload,
  };
}
