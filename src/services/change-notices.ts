/**
 * Single change-notices client entry point used by the lecturer change form.
 * Swap the mock export here when the backend provides the change-notices endpoint.
 */
export { changeNoticesService } from '@/services/change-notices-mock';
export type {
  ChangeNoticeScope,
  ChangeNoticesService,
  ChangeNoticeSubmitError,
  SubmitChangeNoticeInput,
  SubmitChangeNoticeResult,
} from '@/services/change-notices-types';
