import type { BaseRole } from './email-domains.ts';

export type EffectiveRole = BaseRole | 'starosta' | 'admin';

export function effectiveRole(
  baseRole: BaseRole,
  activeAssignmentRoles: readonly string[],
): EffectiveRole {
  if (activeAssignmentRoles.includes('admin')) return 'admin';
  if (activeAssignmentRoles.includes('starosta')) return 'starosta';
  return baseRole;
}
