/**
 * Single role-assignments client entry point used by the admin panel.
 * Swap the mock export here when the backend provides the admin endpoints (SCRUM-55).
 */
export { roleAssignmentsService } from '@/services/role-assignments-mock';
export type { RoleAdmin, RoleAssignmentsResult, RoleAssignmentsService, StarostaRow } from '@/services/role-assignments-types';
