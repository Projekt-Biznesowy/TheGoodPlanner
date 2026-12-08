import { describe, expect, test } from '@jest/globals';

import type { ParsedOferta, ParsedZajecia } from '@/data/plan-parser';
import { cohortFromOferta, groupsFromOferta } from '@/data/plan-groups-import';

function cls(rodzaj: string, grupa: string | null): ParsedZajecia {
  return {
    przedmiot: 'Przedmiot',
    prowadzacy: 'dr X',
    rodzaj,
    grupa,
    sala: null,
    sposob: 'stacjonarnie',
    godzina: { od: '08:00', do: '09:30' },
    tydzien: null,
    uwagi: null,
  };
}

function oferta(classes: ParsedZajecia[], extra: Partial<ParsedOferta> = {}): ParsedOferta {
  return {
    id: 'i-st-sem-1',
    etykieta: 'I st. sem. 1',
    stopien: 1,
    semestr: 1,
    kierunek: 'Informatyka',
    specjalnosc: null,
    plan: [{ dzien: 'Poniedziałek', zajecia: classes }],
    ...extra,
  };
}

describe('groupsFromOferta – INF layout', () => {
  const groups = groupsFromOferta(
    oferta([
      cls('W', 'cały rocznik / wskazani uczestnicy'),
      cls('L', 'GL2'),
      cls('L', 'GL1'),
      cls('P', 'GL1'),
      cls('L', 'GL10'),
      cls('C', 'C1 (GL1+GL2)'),
      cls('C', 'grupa językowa J2 (mieszana)'),
      cls('C', 'grupa językowa J1 (mieszana)'),
      cls('C', 'poziom C1 · GL3 + GL2'),
      cls('C', 'poziom B2 · wszystkie grupy (grupa mieszana)'),
      cls('C', 'grupa obieralna 1'),
      cls('W', 'Grupa ochotników GL1–GL6'),
      cls('WF', 'gr. 1'),
      cls('L', 'CY_GL1 + CY_GL2'),
      cls('W', null),
    ]),
  );

  test('GL groups are dean groups (as GET /groups classifies them), with no parents, in natural order', () => {
    expect(groups.filter((group) => group.kind === 'dean')).toEqual([
      { code: 'GL1', kind: 'dean', label: 'GL1', parentCodes: [] },
      { code: 'GL2', kind: 'dean', label: 'GL2', parentCodes: [] },
      { code: 'GL10', kind: 'dean', label: 'GL10', parentCodes: [] },
    ]);
    expect(groups.some((group) => group.kind === 'lab')).toBe(false);
  });

  test('prefixed and unnumbered GL codes are dean groups too, whatever classes use them', () => {
    const prefixed = groupsFromOferta(oferta([cls('L', 'CY_GL2'), cls('C', 'SIRR_GL'), cls('W', 'DS_GL1')]));
    expect(prefixed.map((group) => [group.code, group.kind])).toEqual([
      ['CY_GL2', 'dean'],
      ['DS_GL1', 'dean'],
      ['SIRR_GL', 'dean'],
    ]);
  });

  test('an exercise group written as "C1 (GL1+GL2)" belongs to both GL groups', () => {
    expect(groups.filter((group) => group.kind === 'exercise')).toEqual([
      { code: 'C1', kind: 'exercise', label: 'C1 (GL1+GL2)', parentCodes: ['GL1', 'GL2'] },
    ]);
  });

  test('language groups get short codes; level groups keep the GL groups they are for', () => {
    expect(groups.filter((group) => group.kind === 'language')).toEqual([
      { code: 'B2', kind: 'language', label: 'poziom B2 · wszystkie grupy (grupa mieszana)', parentCodes: [] },
      { code: 'C1 (GL3+GL2)', kind: 'language', label: 'poziom C1 · GL3 + GL2', parentCodes: ['GL3', 'GL2'] },
      { code: 'J1', kind: 'language', label: 'grupa językowa J1 (mieszana)', parentCodes: [] },
      { code: 'J2', kind: 'language', label: 'grupa językowa J2 (mieszana)', parentCodes: [] },
    ]);
  });

  test('whole-year labels, electives, volunteers, PE groups and shared classes are not groups to choose', () => {
    const codes = groups.map((group) => group.code);
    expect(codes).not.toContain('grupa obieralna 1');
    expect(codes).not.toContain('gr. 1');
    expect(codes.some((code) => code.includes('ochotników'))).toBe(false);
    expect(codes.some((code) => code.includes('+ CY'))).toBe(false);
    expect(codes.some((code) => code.includes('rocznik'))).toBe(false);
    expect(groups).toHaveLength(8);
  });
});

describe('groupsFromOferta – MAT layout', () => {
  test('a label used by lectures and other classes is the dean group; labs belong to it; lektorat groups are language', () => {
    const groups = groupsFromOferta(
      oferta([
        cls('W', 'grupa 11'),
        cls('ćw', 'grupa 11'),
        cls('lek', 'grupa 11'),
        cls('lab', 'L2'),
        cls('lab', 'L1'),
        cls('lek', '1'),
        cls('lek', '2'),
      ]),
    );
    expect(groups).toEqual([
      { code: 'grupa 11', kind: 'dean', label: 'grupa 11', parentCodes: [] },
      { code: 'L1', kind: 'lab', label: 'L1', parentCodes: ['grupa 11'] },
      { code: 'L2', kind: 'lab', label: 'L2', parentCodes: ['grupa 11'] },
      { code: '1', kind: 'language', label: '1', parentCodes: [] },
      { code: '2', kind: 'language', label: '2', parentCodes: [] },
    ]);
  });

  test('a label used only by lectures (a specialization) is skipped; with several GL groups, exercise codes without parents stay free', () => {
    const groups = groupsFromOferta(
      oferta([
        cls('W', 'CY'),
        cls('W', 'CY + DS + SIRR'),
        cls('C', 'CY_C2'),
        cls('C', 'CY_C1'),
        cls('L', 'CY_GL2'),
        cls('L', 'CY_GL1'),
      ]),
    );
    expect(groups).toEqual([
      { code: 'CY_GL1', kind: 'dean', label: 'CY_GL1', parentCodes: [] },
      { code: 'CY_GL2', kind: 'dean', label: 'CY_GL2', parentCodes: [] },
      { code: 'CY_C1', kind: 'exercise', label: 'CY_C1', parentCodes: [] },
      { code: 'CY_C2', kind: 'exercise', label: 'CY_C2', parentCodes: [] },
    ]);
  });
});

describe('cohortFromOferta', () => {
  test('id joins the file and the plan band; label joins the field and the band', () => {
    expect(cohortFromOferta('inf-zima-2026-2027', oferta([]))).toEqual({
      id: 'inf-zima-2026-2027:i-st-sem-1',
      label: 'Informatyka, I st. sem. 1',
    });
  });

  test('a band without a field keeps its own label', () => {
    expect(cohortFromOferta('inf', oferta([], { id: 'erasmus', etykieta: 'ERASMUS', kierunek: null }))).toEqual({
      id: 'inf:erasmus',
      label: 'ERASMUS',
    });
  });
});
