import { exerciseCodes, type GroupChoice, labCodes } from '@/data/groups';
import {
  baseGroupSize,
  buildSeedRequests,
  EXERCISE_CAPACITY,
  LAB_CAPACITY,
  LANGUAGE_GROUP,
  SEED_MEMBERS,
  STAROSTA_NAMES,
} from '@/data/mock-group-changes';
import { planGroupName } from '@/data/plan-groups';
import type {
  ChangeableKind,
  GroupChangeRequest,
  GroupChangesError,
  GroupChangesResult,
  GroupChangesService,
  GroupChangesUser,
  GroupInfo,
  GroupMember,
  GroupOption,
} from '@/services/group-changes-types';
import { type MockDirectory, mockDirectory } from '@/services/mock-directory';

interface GroupChangesMockOptions {
  /** Simulated network delay, so the screen can show its loading state. */
  delayMs?: number;
  now?: () => Date;
  /** Shared mock state; when given, the starosta of a group comes from the role assignments (SCRUM-75). */
  directory?: MockDirectory;
}

interface Assignment {
  name: string;
  choice: GroupChoice;
  /** True once an approval or a move changed it; until then the session's choice applies. */
  changedByService: boolean;
}

const CAPACITY: Record<ChangeableKind, number> = { lab: LAB_CAPACITY, exercise: EXERCISE_CAPACITY };

function codesOf(kind: ChangeableKind, deanGroup: string): string[] {
  return kind === 'lab' ? labCodes(deanGroup) : exerciseCodes(deanGroup);
}

function fail<T>(error: GroupChangesError): GroupChangesResult<T> {
  return { ok: false, error };
}

/** In-memory group-changes service. Requests, moves and sizes live until the app restarts. */
export function createGroupChangesMock({
  delayMs = 300,
  now = () => new Date(),
  directory,
}: GroupChangesMockOptions = {}): GroupChangesService {
  const starostaNameOf = (deanGroup: string): string | null =>
    directory ? (directory.starostaOf(deanGroup)?.name ?? null) : (STAROSTA_NAMES[deanGroup] ?? null);
  const assignments = new Map<string, Assignment>(
    SEED_MEMBERS.map((member) => [member.id, { name: member.name, choice: { ...member.choice }, changedByService: false }]),
  );
  let requests: GroupChangeRequest[] = buildSeedRequests(now());
  const sizes = new Map<string, number>();
  let nextId = requests.length + 1;

  const wait = () => (delayMs > 0 ? new Promise<void>((resolve) => setTimeout(resolve, delayMs)) : Promise.resolve());

  const sizeOf = (deanGroup: string, code: string) => sizes.get(`${deanGroup}:${code}`) ?? baseGroupSize(deanGroup, code);
  const addToSize = (deanGroup: string, code: string, delta: number) =>
    sizes.set(`${deanGroup}:${code}`, sizeOf(deanGroup, code) + delta);
  const isFull = (kind: ChangeableKind, deanGroup: string, code: string) => sizeOf(deanGroup, code) >= CAPACITY[kind];

  /** The session's choice applies until the service changed the assignment. */
  const choiceOf = (user: GroupChangesUser): GroupChoice | null => {
    const known = assignments.get(user.id);
    if (known?.changedByService) {
      return known.choice;
    }
    if (!user.groups) {
      return null;
    }
    if (user.groups.plan) {
      // Plan groups only share codes with the demo groups (GL1 of another cohort), so they stay out of its members.
      return user.groups;
    }
    assignments.set(user.id, { name: user.name, choice: { ...user.groups }, changedByService: false });
    return user.groups;
  };

  /** Dean group the starosta manages, or null when the user is not a starosta with groups. */
  const starostaGroup = (user: GroupChangesUser): string | null =>
    user.role === 'starosta' ? (choiceOf(user)?.deanGroup ?? null) : null;

  const copy = (request: GroupChangeRequest): GroupChangeRequest => ({ ...request });
  const newestFirst = (a: GroupChangeRequest, b: GroupChangeRequest) =>
    new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  const replace = (updated: GroupChangeRequest) => {
    requests = requests.map((item) => (item.id === updated.id ? updated : item));
    return updated;
  };

  const groupInfo = (choice: GroupChoice, kind: ChangeableKind | 'dean'): GroupInfo => {
    if (kind === 'dean') {
      return {
        code: choice.deanGroup,
        kind: 'dean',
        name: `Grupa dziekańska ${choice.deanGroup}`,
        parentCode: null,
        size: sizeOf(choice.deanGroup, choice.deanGroup),
        capacity: null,
      };
    }
    const code = choice[kind];
    return {
      code,
      kind,
      name: `${kind === 'lab' ? 'Laboratoria' : 'Ćwiczenia'} ${code}`,
      parentCode: choice.deanGroup,
      size: sizeOf(choice.deanGroup, code),
      capacity: CAPACITY[kind],
    };
  };

  const optionsFor = (choice: GroupChoice, kind: ChangeableKind): GroupOption[] =>
    codesOf(kind, choice.deanGroup)
      .filter((code) => code !== choice[kind])
      .map((code) => ({
        code,
        size: sizeOf(choice.deanGroup, code),
        capacity: CAPACITY[kind],
        full: isFull(kind, choice.deanGroup, code),
      }));

  /** Moves a student and keeps both subgroup sizes in step. */
  const assign = (studentId: string, kind: ChangeableKind, toGroup: string): GroupChoice | null => {
    const current = assignments.get(studentId);
    if (!current) {
      return null;
    }
    const { deanGroup } = current.choice;
    addToSize(deanGroup, current.choice[kind], -1);
    addToSize(deanGroup, toGroup, 1);
    const choice = { ...current.choice, [kind]: toGroup };
    assignments.set(studentId, { ...current, choice, changedByService: true });
    return choice;
  };

  const decide = async (
    starosta: GroupChangesUser,
    requestId: string,
    status: 'accepted' | 'rejected',
  ): Promise<GroupChangesResult<GroupChangeRequest>> => {
    await wait();
    const deanGroup = starostaGroup(starosta);
    if (!deanGroup) {
      return fail('not-allowed');
    }
    const request = requests.find((item) => item.id === requestId);
    if (!request) {
      return fail('not-found');
    }
    if (request.deanGroup !== deanGroup) {
      return fail('not-allowed');
    }
    if (request.status !== 'pending') {
      return fail('not-pending');
    }
    if (request.studentId === starosta.id) {
      return fail('own-request');
    }
    if (status === 'accepted') {
      // The student may have changed groups since sending (e.g. a new group choice); the request is then outdated.
      const student = assignments.get(request.studentId);
      if (
        !student ||
        student.choice.deanGroup !== request.deanGroup ||
        student.choice[request.kind] !== request.fromGroup
      ) {
        return fail('invalid-target');
      }
      if (isFull(request.kind, request.deanGroup, request.toGroup)) {
        return fail('group-full');
      }
      assign(request.studentId, request.kind, request.toGroup);
    }
    const decided = replace({ ...request, status, decidedBy: starosta.id, decidedAt: now().toISOString() });
    return { ok: true, value: copy(decided) };
  };

  return {
    async getMyGroups(user) {
      await wait();
      const choice = choiceOf(user);
      if (!choice) {
        return fail('no-groups');
      }
      if (choice.plan) {
        // Groups picked from the imported plan: requests do not cover them yet, so no sizes and no targets.
        const plan = { ...choice.plan, groups: choice.plan.groups.map((group) => ({ ...group })) };
        return {
          ok: true,
          value: {
            choice: { ...choice, plan },
            groups: plan.groups.map((group) => ({
              code: group.code,
              kind: group.kind,
              name: planGroupName(group),
              parentCode: null,
              size: 0,
              capacity: null,
            })),
            options: { lab: [], exercise: [] },
            starostaName: null,
          },
        };
      }
      return {
        ok: true,
        value: {
          choice: { ...choice },
          groups: [groupInfo(choice, 'dean'), groupInfo(choice, 'lab'), groupInfo(choice, 'exercise'), { ...LANGUAGE_GROUP }],
          options: { lab: optionsFor(choice, 'lab'), exercise: optionsFor(choice, 'exercise') },
          starostaName: starostaNameOf(choice.deanGroup),
        },
      };
    },

    async listMyRequests(user) {
      await wait();
      return requests.filter((item) => item.studentId === user.id).sort(newestFirst).map(copy);
    },

    async sendRequest(user, input) {
      await wait();
      const choice = choiceOf(user);
      if (!choice) {
        return fail('no-groups');
      }
      if (choice.plan) {
        return fail('invalid-target');
      }
      if (!starostaNameOf(choice.deanGroup)) {
        return fail('no-starosta');
      }
      if (requests.some((item) => item.studentId === user.id && item.status === 'pending')) {
        return fail('request-pending');
      }
      const targets = codesOf(input.kind, choice.deanGroup).filter((code) => code !== choice[input.kind]);
      if (!targets.includes(input.toGroup)) {
        return fail('invalid-target');
      }
      const request: GroupChangeRequest = {
        id: `r-${nextId++}`,
        studentId: user.id,
        studentName: user.name,
        deanGroup: choice.deanGroup,
        kind: input.kind,
        fromGroup: choice[input.kind],
        toGroup: input.toGroup,
        reason: input.reason,
        status: 'pending',
        createdAt: now().toISOString(),
        decidedBy: null,
        decidedAt: null,
      };
      requests = [...requests, request];
      return { ok: true, value: copy(request) };
    },

    async cancelRequest(user, requestId) {
      await wait();
      const request = requests.find((item) => item.id === requestId && item.studentId === user.id);
      if (!request) {
        return fail('not-found');
      }
      if (request.status !== 'pending') {
        return fail('not-pending');
      }
      const cancelled = replace({ ...request, status: 'cancelled', decidedBy: null, decidedAt: now().toISOString() });
      return { ok: true, value: copy(cancelled) };
    },

    async listRequests(starosta) {
      await wait();
      const deanGroup = starostaGroup(starosta);
      if (!deanGroup) {
        return fail('not-allowed');
      }
      return { ok: true, value: requests.filter((item) => item.deanGroup === deanGroup).sort(newestFirst).map(copy) };
    },

    approve(starosta, requestId) {
      return decide(starosta, requestId, 'accepted');
    },

    reject(starosta, requestId) {
      return decide(starosta, requestId, 'rejected');
    },

    async moveStudent(starosta, input) {
      await wait();
      const deanGroup = starostaGroup(starosta);
      if (!deanGroup) {
        return fail('not-allowed');
      }
      if (input.studentId === starosta.id) {
        return fail('own-request');
      }
      const student = assignments.get(input.studentId);
      if (!student) {
        return fail('not-found');
      }
      if (student.choice.deanGroup !== deanGroup) {
        return fail('not-allowed');
      }
      const targets = codesOf(input.kind, deanGroup).filter((code) => code !== student.choice[input.kind]);
      if (!targets.includes(input.toGroup)) {
        return fail('invalid-target');
      }
      if (isFull(input.kind, deanGroup, input.toGroup)) {
        return fail('group-full');
      }
      const choice = assign(input.studentId, input.kind, input.toGroup);
      return choice ? { ok: true, value: { ...choice } } : fail('not-found');
    },

    async listMembers(starosta) {
      await wait();
      const deanGroup = starostaGroup(starosta);
      if (!deanGroup) {
        return fail('not-allowed');
      }
      const members: GroupMember[] = [...assignments.entries()]
        .filter(([, assignment]) => assignment.choice.deanGroup === deanGroup)
        .map(([id, assignment]) => ({ id, name: assignment.name, choice: { ...assignment.choice } }))
        .sort((a, b) => a.name.localeCompare(b.name, 'pl'));
      return { ok: true, value: members };
    },
  };
}

export const groupChangesService = createGroupChangesMock({ directory: mockDirectory });
