/**
 * Single field-plan client entry point used by the plan browser and the plan's saved tabs.
 * Swap the mock export here when the backend provides the field plan endpoint.
 */
export { fieldPlanService } from '@/services/field-plan-mock';
export type { FieldClass, FieldPlanResult, FieldPlanService } from '@/services/field-plan-types';
