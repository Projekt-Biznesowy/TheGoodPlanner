import type { AuthUser, UserRole } from '@/services/auth-types';

/** Start screen of each role. */
export const HOME: Record<UserRole, '/plan' | '/prowadzacy' | '/admin'> = {
  student: '/plan',
  prowadzacy: '/prowadzacy',
  admin: '/admin',
};

/** Screen after signing in: a student without groups picks them first. */
export function homeFor(user: Pick<AuthUser, 'role' | 'groups'>): '/wybor-grupy' | '/plan' | '/prowadzacy' | '/admin' {
  if (user.role === 'student' && !user.groups) {
    return '/wybor-grupy';
  }
  return HOME[user.role];
}
