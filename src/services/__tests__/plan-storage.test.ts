import { beforeEach, describe, expect, test } from '@jest/globals';

import { createStoredPlanRecord, StoredPlanRecord } from '@/data/import-file';
import { StructuredPlan } from '@/data/plan-parser';
import { checkPlanPersistence, createPlanStorage, PlanStorageService } from '@/services/plan-storage';

describe('PlanStorageService (AC 1 & Step 4)', () => {
  let storage: PlanStorageService;

  beforeEach(() => {
    storage = createPlanStorage();
  });

  const mockRecord: StoredPlanRecord = createStoredPlanRecord({
    originalName: 'inf-zima-2026-2027.xlsx',
    standardizedName: 'INFORMATYKA-ZIMA-2026-2027.xlsx',
    format: 'xlsx',
    sizeBytes: 64650,
    semester: 'Zimowy 2026/27',
    uploader: 'admin@pk.edu.pl',
    convertedFromXls: false,
    totalRows: 373,
    sheetNames: ['I st. sem. 1', 'II st. sem. 2 CY'],
  });

  const mockStructuredPlan: StructuredPlan = {
    wydzial: {
      nazwa: 'Wydział INFORMATYKI I MATEMATYKI',
      oferty: [
        {
          id: 'i-st-sem-1',
          etykieta: 'I st. sem. 1',
          stopien: 1,
          semestr: 1,
          kierunek: 'Informatyka',
          specjalnosc: null,
          plan: [
            {
              dzien: 'poniedzialek',
              zajecia: [
                {
                  przedmiot: 'Systemy operacyjne',
                  prowadzacy: 'Kowalski Jan',
                  rodzaj: 'W',
                  grupa: 'GL1',
                  sala: 'A-1',
                  sposob: 'stacjonarnie',
                  godzina: { od: '08:30', do: '10:00' },
                  tydzien: 'co tydz.',
                  uwagi: null,
                },
              ],
            },
          ],
        },
      ],
    },
    _meta: {
      sourceFile: 'inf-zima-2026-2027.xlsx',
      parsedAt: '2026-11-23T20:00:00.000Z',
      totalZajecia: 1,
      formatDetected: 'inf',
    },
  };

  test('generates unique ID and stores metadata correctly (AC 1)', () => {
    expect(mockRecord.id).toMatch(/^plan_\d+_[a-z0-9]+$/);
    expect(mockRecord.semester).toBe('Zimowy 2026/27');
    expect(mockRecord.uploader).toBe('admin@pk.edu.pl');
    expect(mockRecord.uploadDate).toBeTruthy();

    const entry = storage.savePlan({ record: mockRecord });
    expect(entry.record.id).toBe(mockRecord.id);

    const fetched = storage.getPlanRecord(mockRecord.id);
    expect(fetched).not.toBeNull();
    expect(fetched?.standardizedName).toBe('INFORMATYKA-ZIMA-2026-2027.xlsx');
    expect(fetched?.semester).toBe('Zimowy 2026/27');
    expect(fetched?.uploader).toBe('admin@pk.edu.pl');
  });

  test('stores and retrieves structured parsed plan JSON', () => {
    storage.savePlan({
      record: mockRecord,
      structuredPlan: mockStructuredPlan,
    });

    const parsed = storage.getStructuredPlan(mockRecord.id);
    expect(parsed).not.toBeNull();
    expect(parsed?.wydzial.nazwa).toBe('Wydział INFORMATYKI I MATEMATYKI');
    expect(parsed?.wydzial.oferty).toHaveLength(1);
    expect(parsed?.wydzial.oferty[0].id).toBe('i-st-sem-1');
    expect(parsed?.wydzial.oferty[0].plan[0].zajecia[0].przedmiot).toBe('Systemy operacyjne');
  });

  test('manages active plan and handles plan replacement', () => {
    const entry1 = storage.savePlan({ record: mockRecord, activate: true });
    expect(storage.getActivePlan()?.record.id).toBe(entry1.record.id);

    const record2: StoredPlanRecord = createStoredPlanRecord({
      originalName: 'mat-zima-2026-2027.xls',
      standardizedName: 'MATEMATYKA-ZIMA-2026-2027.xlsx',
      format: 'xlsx',
      sizeBytes: 45000,
      semester: 'Zimowy 2026/27',
      uploader: 'admin2@pk.edu.pl',
    });

    const entry2 = storage.savePlan({ record: record2, activate: true });
    expect(storage.getActivePlan()?.record.id).toBe(entry2.record.id);
    expect(storage.getPlanRecord(mockRecord.id)).not.toBeNull();
  });

  test('lists all plans sorted by uploadDate descending', () => {
    storage.savePlan({ record: mockRecord });

    const record2 = createStoredPlanRecord({
      originalName: 'new.xlsx',
      standardizedName: 'NEW-ZIMA-2026-2027.xlsx',
      format: 'xlsx',
      sizeBytes: 12000,
      semester: 'Zimowy 2026/27',
      uploader: 'admin@pk.edu.pl',
    });
    storage.savePlan({ record: record2 });

    const list = storage.listPlans();
    expect(list).toHaveLength(2);
    expect(list[0].id).toBe(record2.id);
  });

  test('persistToDisk executes gracefully across platforms', async () => {
    storage.savePlan({
      record: mockRecord,
      structuredPlan: mockStructuredPlan,
      rawBytes: new Uint8Array([1, 2, 3]),
    });

    const result = await storage.persistToDisk(mockRecord.id);
    expect(typeof result).toBe('object');
  });

  test('checkPlanPersistence checks memory and disk state correctly', async () => {
    storage.savePlan({
      record: mockRecord,
      structuredPlan: mockStructuredPlan,
      rawBytes: new Uint8Array([1, 2, 3]),
      activate: true,
    });

    const status = await checkPlanPersistence(mockRecord.id, storage);
    expect(status.inMemory).toBe(true);
    expect(status.isActive).toBe(true);
    expect(status.id).toBe(mockRecord.id);
    expect(status.standardizedName).toBe('INFORMATYKA-ZIMA-2026-2027.xlsx');
  });
});
