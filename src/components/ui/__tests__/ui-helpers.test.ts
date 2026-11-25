import { describe, expect, jest, test } from '@jest/globals';

import { changeKindToTone } from '@/components/ui/status-badge';

jest.mock('@/global.css', () => ({}));

describe('changeKindToTone', () => {
  test('maps schedule change kinds to Figma semantic tones', () => {
    expect(changeKindToTone('room')).toBe('warning');
    expect(changeKindToTone('time')).toBe('warning');
    expect(changeKindToTone('cancellation')).toBe('danger');
    expect(changeKindToTone('extra')).toBe('info');
    expect(changeKindToTone(undefined)).toBe('warning');
  });
});
