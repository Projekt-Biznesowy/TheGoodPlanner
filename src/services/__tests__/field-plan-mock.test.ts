import { describe, expect, test } from '@jest/globals';

import { createFieldPlanMock } from '@/services/field-plan-mock';

describe('field plan mock', () => {
  test('returns the classes of other groups from the prototype', async () => {
    const result = await createFieldPlanMock({ delayMs: 0 }).listClasses();
    if (!result.ok) {
      throw new Error('expected classes');
    }

    expect(result.classes.map((item) => [item.id, item.dayId, item.groupLabel, item.lecturer])).toEqual([
      ['field-gl2-l5-db', 'tue-10', 'GL2 · L5', 'dr Anna Nowak'],
      ['field-gl2-c3-net', 'fri-13', 'GL2 · C3', 'mgr Piotr Zieliński'],
      ['field-gl3-p2-io', 'thu-12', 'GL3 · P2', 'dr Ewa Mazur'],
    ]);
    expect(result.classes.every((item) => !item.mine)).toBe(true);
  });

  test('returns copies', async () => {
    const service = createFieldPlanMock({ delayMs: 0 });
    const first = await service.listClasses();
    if (first.ok) {
      first.classes[0].title = 'zmienione';
    }
    const second = await service.listClasses();
    expect(second.ok && second.classes[0].title).toBe('Bazy danych');
  });
});
