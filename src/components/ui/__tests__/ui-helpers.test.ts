import { describe, expect, jest, test } from '@jest/globals';

import { changeKindToTone } from '@/components/ui/status-badge';

jest.mock('@/global.css', () => ({}));

describe('changeKindToTone', () => {
  test('maps schedule change kinds to Figma semantic tones', () => {
    expect(changeKindToTone('sala')).toBe('warning');
    expect(changeKindToTone('termin')).toBe('warning');
    expect(changeKindToTone('odwolanie')).toBe('danger');
    expect(changeKindToTone('dodatkowe')).toBe('info');
    expect(changeKindToTone(undefined)).toBe('warning');
  });
});
