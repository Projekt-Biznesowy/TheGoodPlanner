import type { AuthUser, UserRole } from '@/services/auth-types';

export type HomeHref = '/' | '/group-choice' | '/student/plan' | '/lecturer' | '/admin';

/** Start screen of each role. Starosta shares the student home screen. */
export const HOME: Record<UserRole, '/student/plan' | '/lecturer' | '/admin'> = {
  student: '/student/plan',
  starosta: '/student/plan',
  lecturer: '/lecturer',
  admin: '/admin',
};

export interface RouteAccess {
  auth: boolean;
  groupChoice: boolean;
  student: boolean;
  starosta: boolean;
  lecturer: boolean;
  admin: boolean;
}

/** Screen after signing in: a student or starosta without groups picks them first. */
export function homeFor(user: Pick<AuthUser, 'role' | 'groups'>): Exclude<HomeHref, '/'> {
  if ((user.role === 'student' || user.role === 'starosta') && !user.groups) {
    return '/group-choice';
  }
  return HOME[user.role];
}

/** Declarative route group access matrix used by `<Stack.Protected>` in the root layout. */
export function routeAccessFor(user: Pick<AuthUser, 'role' | 'groups'> | null): RouteAccess {
  if (!user) {
    return {
      auth: true,
      groupChoice: false,
      student: false,
      starosta: false,
      lecturer: false,
      admin: false,
    };
  }

  const isStudentLike = user.role === 'student' || user.role === 'starosta';
  const needsGroups = isStudentLike && !user.groups;

  return {
    auth: false,
    groupChoice: needsGroups,
    student: isStudentLike && !needsGroups,
    starosta: user.role === 'starosta' && !needsGroups,
    lecturer: user.role === 'lecturer',
    admin: user.role === 'admin',
  };
}

/** Fallback redirect target whenever a user hits a guarded route outside their role. */
export function redirectTargetFor(user: Pick<AuthUser, 'role' | 'groups'> | null): HomeHref {
  return user ? homeFor(user) : '/';
}
