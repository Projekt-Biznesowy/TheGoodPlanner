import { describe, expect, test } from '@jest/globals';
import * as XLSX from 'xlsx';

import {
  parseMatCell,
  parsePlanToStructuredJson,
  StructuredPlan,
} from '@/data/plan-parser';

/** Helper: build an XLSX buffer from a 2D array and optional sheet name. */
function makeXlsxBuffer(data: unknown[][], sheetName = 'Plan'): Uint8Array {
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet(data);
  XLSX.utils.book_append_sheet(wb, ws, sheetName);
  return new Uint8Array(XLSX.write(wb, { bookType: 'xlsx', type: 'array' }));
}

// ─── INF-format fixture ───────────────────────────────────────────────────────

function makeInfRows(): unknown[][] {
  // Row 0 – wydzial header
  const r0: (string | undefined)[] = ['WYDZIAŁ INFORMATYKI I MATEMATYKI — ZIMA 2026/2027'];
  // Row 1 – tryb
  const r1: (string | undefined)[] = ['STUDIA STACJONARNE — I STOPIEŃ'];
  // Row 2-3 – notes (ignored)
  const r2: (string | undefined)[] = ['Plan roboczy'];
  const r3: (string | undefined)[] = ['W — wykład'];
  // Row 4 – semester bands (col 2 = I st. sem. 1)
  const r4: (string | undefined)[] = new Array(10).fill(undefined);
  r4[2] = 'I st. sem. 1';
  // Row 5 – group headers
  const r5: (string | undefined)[] = new Array(10).fill(undefined);
  r5[2] = 'GL1';
  r5[3] = 'GL2';
  // Row 6 – day header
  const r6: (string | undefined)[] = ['PONIEDZIAŁEK'];
  // Row 7 – class data
  const r7: (string | undefined)[] = new Array(10).fill(undefined);
  r7[0] = 'PONIEDZIAŁEK';
  r7[1] = '08:30';
  r7[2] = 'Systemy operacyjne — W\nKowalski Jan\nGL1\n08:30–10:00 · s. A-1\nco tydz.';
  r7[3] = 'Bazy danych — L\nNowak Anna\nGL2\n08:30–10:00 · s. L2\nA';
  // Row 8 – WTOREK
  const r8: (string | undefined)[] = ['WTOREK'];
  const r9: (string | undefined)[] = new Array(10).fill(undefined);
  r9[0] = 'WTOREK';
  r9[2] = 'Sieci komputerowe — L\nWiśniewski Adam\nGL1\n10:15–12:00 · ONLINE\nB';

  return [r0, r1, r2, r3, r4, r5, r6, r7, r8, r9];
}

describe('parsePlanToStructuredJson – INF format', () => {
  let result: StructuredPlan;

  test('parses without throwing', () => {
    const buf = makeXlsxBuffer(makeInfRows(), '2026_2027');
    result = parsePlanToStructuredJson(buf, 'inf-zima-2026-2027.xlsx');
    expect(result).toBeDefined();
  });

  test('detects format as inf', () => {
    expect(result._meta.formatDetected).toBe('inf');
  });

  test('extracts wydzial name', () => {
    expect(result.wydzial.nazwa).toContain('Wydział');
  });

  test('produces oferty partitioned by bands', () => {
    expect(result.wydzial.oferty.length).toBeGreaterThan(0);
    const o = result.wydzial.oferty[0];
    expect(o.id).toBe('i-st-sem-1');
    expect(o.etykieta).toBe('I st. sem. 1');
    expect(o.stopien).toBe(1);
    expect(o.semestr).toBe(1);
    expect(o.kierunek).toBe('Informatyka');
  });

  test('produces at least one dzien with zajecia in the oferta', () => {
    const plan = result.wydzial.oferty[0]?.plan ?? [];
    const withZajecia = plan.filter((d) => d.zajecia.length > 0);
    expect(withZajecia.length).toBeGreaterThan(0);
  });

  test('class has required fields', () => {
    const zajecia = result.wydzial.oferty[0]?.plan.flatMap((d) => d.zajecia) ?? [];
    expect(zajecia.length).toBeGreaterThan(0);
    const z = zajecia[0];
    expect(z.przedmiot).toBeTruthy();
    expect(z.prowadzacy).toBeTruthy();
    expect(z.rodzaj).not.toBe('');
    expect(z.godzina.od).toBeTruthy();
    expect(z.godzina.do).toBeTruthy();
  });

  test('correctly parses GL1 class on poniedziałek', () => {
    const pon = result.wydzial.oferty[0]?.plan.find((d) => d.dzien === 'poniedzialek');
    expect(pon).toBeDefined();
    const sys = pon!.zajecia.find((z) => z.przedmiot === 'Systemy operacyjne');
    expect(sys).toBeDefined();
    expect(sys!.rodzaj).toBe('W');
    expect(sys!.sala).toBe('A-1');
    expect(sys!.sposob).toBe('stacjonarnie');
    expect(sys!.godzina).toEqual({ od: '08:30', do: '10:00' });
    expect(sys!.grupa).toBe('GL1');
  });

  test('correctly detects online class', () => {
    const wt = result.wydzial.oferty[0]?.plan.find((d) => d.dzien === 'wtorek');
    const onlineClass = wt?.zajecia.find((z) => z.sposob === 'online');
    expect(onlineClass).toBeDefined();
    expect(onlineClass!.sala).toBeNull();
  });

  test('meta contains totalZajecia count', () => {
    expect(result._meta.totalZajecia).toBeGreaterThan(0);
  });
});

// ─── MAT-format fixture ───────────────────────────────────────────────────────

function makeMatRows(): unknown[][] {
  const pad = (s: string, len: number) => s + ' '.repeat(Math.max(0, len - s.length));
  const r0: (string | undefined)[] = [' WYDZIAŁ INFORMATYKI I MATEMATYKI'];
  const r1: (string | undefined)[] = new Array(5).fill(undefined);
  const r2 = r1.slice();
  const r3 = r1.slice();
  const r4: (string | undefined)[] = ['semestr zimowy    2026/27'];
  const r5 = r1.slice();
  const r6 = r1.slice();
  const r7: (string | undefined)[] = ['KIERUNEK  MATEMATYKA'];
  const r8: (string | undefined)[] = [undefined, 'Godziny', 'I stopień'];
  const r9: (string | undefined)[] = [undefined, undefined, 'ROK  I'];
  const r10: (string | undefined)[] = [undefined, undefined, 'grupa 11'];
  const r11: (string | undefined)[] = [
    'PONIEDZIAŁEK',
    undefined,
    pad('Analiza mat. I - wykład', 40) +
      pad('dr B. Nowak', 30) +
      pad('9:15 - 10:45', 20) +
      's. S3',
  ];
  const r12: (string | undefined)[] = new Array(5).fill(undefined);
  const r13: (string | undefined)[] = [undefined, '9.00'];
  const r14 = r12.slice();
  const r15: (string | undefined)[] = ['WTOREK'];
  const r16: (string | undefined)[] = [
    undefined,
    undefined,
    pad('Geometria - ćw.', 40) + pad('dr A. Kowalski', 30) + pad('11:00 - 12:30', 20) + 's. S2',
  ];

  return [r0, r1, r2, r3, r4, r5, r6, r7, r8, r9, r10, r11, r12, r13, r14, r15, r16];
}

describe('parsePlanToStructuredJson – MAT format', () => {
  let result: StructuredPlan;

  test('parses without throwing', () => {
    const buf = makeXlsxBuffer(makeMatRows(), 'Matematyka');
    result = parsePlanToStructuredJson(buf, 'mat-zima-2026-2027.xls');
    expect(result).toBeDefined();
  });

  test('detects format as mat', () => {
    expect(result._meta.formatDetected).toBe('mat');
  });

  test('extracts oferty with kierunek as Matematyka', () => {
    expect(result.wydzial.oferty.length).toBeGreaterThan(0);
    expect(result.wydzial.oferty[0]?.kierunek).toMatch(/MATEMATYKA/i);
    expect(result.wydzial.oferty[0]?.stopien).toBe(1);
    expect(result.wydzial.oferty[0]?.semestr).toBe(1);
  });

  test('produces zajecia for poniedziałek', () => {
    const plan = result.wydzial.oferty[0]?.plan ?? [];
    const pon = plan.find((d) => d.dzien === 'poniedzialek');
    expect(pon).toBeDefined();
    expect(pon!.zajecia.length).toBeGreaterThan(0);
  });

  test('class fields are populated and normalized', () => {
    const zajecia = result.wydzial.oferty[0]?.plan.flatMap((d) => d.zajecia) ?? [];
    const z = zajecia[0];
    expect(z).toBeDefined();
    expect(z.godzina.od).toBe('09:15');
    expect(z.godzina.do).toBe('10:45');
    expect(z.sala).toBe('s. S3');
    expect(z.rodzaj).toBe('W');
    expect(z.grupa).toBe('grupa 11');
    expect((z as unknown as Record<string, unknown>).grupaKolumny).toBeUndefined();
  });
});

// ─── Targeted pattern extraction unit tests ───────────────────────────────────

describe('parseMatCell – pattern extraction', () => {
  test('extracts subject and kind from "Analiza mat. III - ćw."', () => {
    const raw =
      'Analiza mat. III - ćw.                               dr hab. I. Mykytyuk, prof. PK                          7:30 - 9:00                   s. S2';
    const parsed = parseMatCell(raw, 'grupa 21');
    expect(parsed).not.toBeNull();
    expect(parsed!.przedmiot).toBe('Analiza mat. III');
    expect(parsed!.rodzaj).toBe('ćw');
    expect(parsed!.prowadzacy).toBe('dr hab. I. Mykytyuk, prof. PK');
    expect(parsed!.godzina).toEqual({ od: '07:30', do: '09:00' });
    expect(parsed!.sala).toBe('s. S2');
    expect(parsed!.grupa).toBe('grupa 21');
  });

  test('extracts teacher, kind, and inline group from "Excel dla MFiE - lab. mgr Ł. Kubica gr.L1"', () => {
    const raw = 'Excel dla MFiE - lab. mgr Ł. Kubica gr.L1 18:15 - 19:45 s. 303 (co 2 tygodnie)';
    const parsed = parseMatCell(raw, 'Mat. F i E 1');
    expect(parsed).not.toBeNull();
    expect(parsed!.przedmiot).toBe('Excel dla MFiE');
    expect(parsed!.rodzaj).toBe('lab');
    expect(parsed!.prowadzacy).toBe('mgr Ł. Kubica');
    expect(parsed!.grupa).toBe('L1');
    expect(parsed!.godzina).toEqual({ od: '18:15', do: '19:45' });
    expect(parsed!.sala).toBe('s. 303');
    expect(parsed!.tydzien).toBe('co 2 tygodnie');
  });

  test('extracts language class from "J. angielski gr.1 mgr A. Łyczko 14:30 - 16:00 s. 152 SJO"', () => {
    const raw = 'J. angielski gr.1 mgr A. Łyczko  14:30 - 16:00 s. 152 SJO';
    const parsed = parseMatCell(raw, 'grupa 11');
    expect(parsed).not.toBeNull();
    expect(parsed!.przedmiot).toBe('J. angielski');
    expect(parsed!.grupa).toBe('1');
    expect(parsed!.prowadzacy).toBe('mgr A. Łyczko');
    expect(parsed!.godzina).toEqual({ od: '14:30', do: '16:00' });
    expect(parsed!.sala).toBe('s. 152 SJO');
    expect(parsed!.rodzaj).toBe('lek');
  });

  test('filters out room explanations / legend artifacts', () => {
    const legend =
      'H/C - hala Czyżyny                                                                    H/K - Hala Kamienna                                                               A/S/K - aerobik/siłownia Hala Kamienna                                           K/M - kobiety/mężczyźni                                                           S2, S3 - budynek GIL';
    const parsed = parseMatCell(legend, 'grupa 11');
    expect(parsed).toBeNull();
  });

  test('falls back to column group when cell has no inline group', () => {
    const raw = 'Algebra - wykład dr K. Kular 16:15 - 17:45 ZDALNIE';
    const parsed = parseMatCell(raw, 'grupa 21');
    expect(parsed).not.toBeNull();
    expect(parsed!.grupa).toBe('grupa 21');
    expect(parsed!.sposob).toBe('online');
    expect(parsed!.sala).toBeNull();
    expect(parsed!.rodzaj).toBe('W');
  });
});
