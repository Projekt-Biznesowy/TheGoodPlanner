/**
 * Structured PK schedule plan parser (Step 1.5).
 *
 * Converts raw SheetJS row-arrays (from parsePlanFileToJson) into a typed,
 * human-readable JSON tree that matches the target schema:
 *   wydzial → oferty → plan → zajecia
 *
 * Two cell formats are supported:
 *   - INF format (new, newline-delimited)  — used by inf-zima-2026-2027.xlsx
 *   - MAT format (legacy, whitespace-padded) — used by mat-*.xls files
 */

import * as XLSX from 'xlsx';

// ─── Types ───────────────────────────────────────────────────────────────────

export interface ParsedZajecia {
  przedmiot: string;
  prowadzacy: string;
  rodzaj: string;
  /** Group code from cell content or column header (e.g. "GL2", "L1", "grupa 11") */
  grupa: string | null;
  sala: string | null;
  sposob: 'stacjonarnie' | 'online';
  godzina: { od: string | null; do: string | null };
  tydzien: string | null;
  uwagi: string | null;
}

export interface ParsedDzien {
  dzien: string;
  zajecia: ParsedZajecia[];
}

export interface ParsedOferta {
  id: string;
  etykieta: string;
  stopien: number | null;
  semestr: number | null;
  kierunek: string | null;
  specjalnosc: string | null;
  plan: ParsedDzien[];
}

export interface ParsedWydzial {
  nazwa: string;
  oferty: ParsedOferta[];
}

export interface StructuredPlan {
  wydzial: ParsedWydzial;
  _meta: {
    sourceFile?: string;
    parsedAt: string;
    totalZajecia: number;
    formatDetected: 'inf' | 'mat' | 'unknown';
  };
}

// ─── Constants ────────────────────────────────────────────────────────────────

const DAYS_PL = ['PONIEDZIAŁEK', 'WTOREK', 'ŚRODA', 'CZWARTEK', 'PIĄTEK', 'SOBOTA', 'NIEDZIELA'];

const DAY_ID: Record<string, string> = {
  PONIEDZIAŁEK: 'poniedzialek',
  WTOREK: 'wtorek',
  ŚRODA: 'sroda',
  CZWARTEK: 'czwartek',
  PIĄTEK: 'piatek',
  SOBOTA: 'sobota',
  NIEDZIELA: 'niedziela',
};

const LEGEND_PATTERN =
  /hala Czyżyny|Hala Kamienna|kobiety\/mężczyźni|budynek GIL|budynek WIEiK|budynek Houston|budynek WITCh|Działownia|Studium Języków Obcych|Podział godzin może ulec|INFORMACJE ORGANIZACYJNE|PARKING|termin do ustalenia/i;

const RODZAJ_MAP: [RegExp, string][] = [
  [/\bW\/C\b/i, 'W/C'],
  [/\bW\+L\b/i, 'W+L'],
  [/\bW\b/i, 'W'],
  [/\bL\b/i, 'L'],
  [/\bC\b/i, 'C'],
  [/\bP\b/i, 'P'],
  [/\bS\b/i, 'S'],
  [/wykład|wyk\b/i, 'W'],
  [/laborator|lab\b/i, 'lab'],
  [/ćwicz|ćw\b/i, 'ćw'],
  [/projekt|proj\b/i, 'proj'],
  [/seminarium|sem\b/i, 'sem'],
  [/lektorat|lek\b/i, 'lek'],
  [/wf|wychowanie/i, 'WF'],
];

// ─── Helpers ──────────────────────────────────────────────────────────────────

function cleanText(t: string): string {
  return t ? t.replace(/\s+/g, ' ').trim() : '';
}

function normalizeTime(t: string): string {
  return t.replace('.', ':').padStart(5, '0');
}

function slugify(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function detectRodzaj(titleWithType: string): { przedmiot: string; rodzaj: string } {
  if (/^WF\b/i.test(titleWithType)) {
    return { przedmiot: 'WF', rodzaj: 'WF' };
  }
  const dashMatch = titleWithType.match(/^(.+?)\s*[—–-]+\s*([A-Za-z0-9/+\s.]+)\s*$/);
  if (dashMatch) {
    const rawKind = dashMatch[2].trim();
    const przedmiot = dashMatch[1].trim();
    for (const [re, kind] of RODZAJ_MAP) {
      if (re.test(rawKind)) return { przedmiot, rodzaj: kind };
    }
    return { przedmiot, rodzaj: rawKind.toUpperCase() };
  }
  return { przedmiot: titleWithType.trim(), rodzaj: '?' };
}

// ─── Cell parsers ─────────────────────────────────────────────────────────────

/**
 * Parser for INF-format cells (newline-delimited, 4-5 lines):
 *   Line 0: Przedmiot — Rodzaj
 *   Line 1: Prowadzący
 *   Line 2: Grupa
 *   Line 3: HH:MM–HH:MM · s. Sala  |  ONLINE
 *   Line 4: Tydzień / A / B / bez ...
 */
export function parseInfCell(raw: string, groupHeader: string | null = null): ParsedZajecia | null {
  if (LEGEND_PATTERN.test(raw)) return null;

  const lines = raw
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return null;

  const { przedmiot, rodzaj } = detectRodzaj(lines[0]);
  const prowadzacy = lines[1] ?? '';
  const inlineGrupa = lines[2] ?? null;
  const grupa = inlineGrupa || groupHeader || null;

  const timeLine = lines[3] ?? '';
  const timeMatch = timeLine.match(/(\d{1,2}:\d{2})[–-](\d{1,2}:\d{2})\s*[·•]?\s*(.*)/);
  if (!timeMatch) return null;

  const od = timeMatch[1];
  const doCzas = timeMatch[2];
  const salaRaw = timeMatch[3].trim();
  const isOnline = salaRaw === 'ONLINE';
  const sala = isOnline ? null : salaRaw.replace(/^s\.\s*/, '') || null;
  const sposob = isOnline ? 'online' : 'stacjonarnie';
  const tydzien = lines[4] ?? 'co tydz.';

  return {
    przedmiot,
    prowadzacy,
    rodzaj,
    grupa,
    sala,
    sposob,
    godzina: { od, do: doCzas },
    tydzien,
    uwagi: null,
  };
}

/**
 * Parser for MAT-format cells (whitespace-padded, inline properties):
 *   Extracts: time, room, online status, remarks, group, teacher, subject, kind.
 */
export function parseMatCell(raw: string, groupHeader: string | null = null): ParsedZajecia | null {
  let str = raw.trim();

  // 1. Exclude legend/room explanation artifacts
  if (LEGEND_PATTERN.test(str)) {
    return null;
  }

  // 2. Scheduled classes in MAT format must contain an inline time range
  const timeMatch = str.match(/\b(\d{1,2}[:.]\d{2})\s*[-–]\s*(\d{1,2}[:.]\d{2})\b/);
  if (!timeMatch) {
    return null;
  }

  const od = normalizeTime(timeMatch[1]);
  const doCzas = normalizeTime(timeMatch[2]);
  str = str.replace(timeMatch[0], ' ');

  // 3. Remarks in parentheses e.g. (co 2 tygodnie od 5.10), (zamiennie), (z przerwą 15 min.)
  let uwagi: string | null = null;
  let tydzien = 'co tydz.';
  const remarkMatches = str.match(/\([^)]+\)/g);
  if (remarkMatches) {
    const combinedRemarks = remarkMatches.map((r) => r.slice(1, -1).trim()).join('; ');
    uwagi = combinedRemarks;
    if (!/osoby\s+zapisane|przerw/i.test(combinedRemarks)) {
      tydzien = combinedRemarks;
    }
    remarkMatches.forEach((r) => {
      str = str.replace(r, ' ');
    });
  }

  // 4. Online mode
  let sposob: 'online' | 'stacjonarnie' = 'stacjonarnie';
  let sala: string | null = null;
  if (/\b(ZDALNIE|ONLINE)\b/i.test(str)) {
    sposob = 'online';
    str = str.replace(/\b(ZDALNIE|ONLINE)\b/gi, ' ');
  }

  // 5. Group extraction: gr. 1, gr.1, gr.L1, gr. L1, gr 1, grupa 11
  let grupa: string | null = null;
  const grMatch = str.match(
    /\b(?:gr\.\s*([A-Za-z0-9_]+)|gr\s+([0-9]+[A-Za-z0-9_]*|L[0-9]+)|grupa\s+([A-Za-z0-9_]+))\b/i
  );
  if (grMatch) {
    grupa = (grMatch[1] || grMatch[2] || grMatch[3]).trim();
    str = str.replace(grMatch[0], ' ');
  } else if (groupHeader) {
    grupa = groupHeader.trim();
  }

  // 6. Room extraction (if not online): s. 152 SJO, s. 1/15, s. S2, s. 303, H/K, H/C
  if (sposob !== 'online') {
    const salaMatch =
      str.match(
        /\b(?:s\.\s*|sala\s+)([0-9A-Z][0-9A-Za-z/]*(?:\s+SJO|\s+WITCh|\s+GIL|\s+Houston)?)\b/
      ) || str.match(/\b(H\/K|H\/C)\b/i);
    if (salaMatch) {
      if (/^H\//i.test(salaMatch[1] || salaMatch[0])) {
        sala = salaMatch[0].toUpperCase() === 'H/K' ? 'Hala Kamienna' : 'Hala Czyżyny';
      } else {
        sala = 's. ' + (salaMatch[1] || salaMatch[0]).trim();
      }
      str = str.replace(salaMatch[0], ' ');
    }
  }

  // 7. Teacher extraction: with title or initial + surname
  let prowadzacy = '';
  const teacherWithTitleRe =
    /\b(?:[Pp]rof\.\s*(?:[Dd]r\s*hab\.\s*)?|[Dd]r\s*hab\.\s*(?:[Pp]rof\.?\s*PK)?|(?:[Dd]r|[Mm]gr)\s*inż\.+\s*|[Dd]r\s+|[Mm]gr\s+)[A-ZĄĆĘŁŃÓŚŹŻ][a-zà-ÿąćęłńóśźż.]*(?:\s*-\s*[A-ZĄĆĘŁŃÓŚŹŻ][a-zà-ÿąćęłńóśźż.]*)?(?:\s*[A-ZĄĆĘŁŃÓŚŹŻ][a-zà-ÿąćęłńóśźż.]*(?:\s*-\s*[A-ZĄĆĘŁŃÓŚŹŻ][a-zà-ÿąćęłńóśźż.]*)?)*(?:,\s*[Pp]rof\.?\s*PK)?/;
  const tMatch1 = str.match(teacherWithTitleRe);
  if (tMatch1) {
    prowadzacy = cleanText(tMatch1[0]);
    str = str.replace(tMatch1[0], ' ');
  } else {
    const tMatch2 = str.match(/\b[A-ZĄĆĘŁŃÓŚŹŻ]\.\s*[A-ZĄĆĘŁŃÓŚŹŻ][a-zà-ÿąćęłńóśźż.]+\b/);
    if (tMatch2) {
      prowadzacy = cleanText(tMatch2[0]);
      str = str.replace(tMatch2[0], ' ');
    }
  }

  // 8. Subject and kind (rodzaj)
  str = cleanText(str);
  let przedmiot = str;
  let rodzaj = '?';

  const kindMatch = str.match(
    /[-–]\s*(ćw\.?|lab\.?|wykład|wyk\.?|s\.|sem\.?|proj\.?|projekt|lektorat|lek\.?|W|L|C|P|S|W\+L|W\/C)\s*$/i
  );
  if (kindMatch) {
    const rawK = kindMatch[1].toLowerCase().replace(/\.$/, '');
    if (rawK === 'wykład' || rawK === 'wyk' || rawK === 'w') rodzaj = 'W';
    else if (rawK === 'ćw' || rawK === 'c') rodzaj = 'ćw';
    else if (rawK === 'lab' || rawK === 'l') rodzaj = 'lab';
    else if (rawK === 'proj' || rawK === 'projekt' || rawK === 'p') rodzaj = 'proj';
    else if (rawK === 's' || rawK === 'sem') rodzaj = 'sem';
    else if (rawK === 'w+l') rodzaj = 'W+L';
    else if (rawK === 'w/c') rodzaj = 'W/C';
    else if (rawK === 'lek' || rawK === 'lektorat') rodzaj = 'lek';
    else rodzaj = rawK;

    przedmiot = str.slice(0, kindMatch.index).trim();
  } else if (/^Sem(?:\.|inarium)\s*dyplomowe/i.test(str)) {
    rodzaj = 'sem';
    przedmiot = 'Seminarium dyplomowe';
  } else if (/^Seminarium/i.test(str)) {
    rodzaj = 'sem';
    przedmiot = 'Seminarium';
  } else if (/angielski|english|niemiecki/i.test(str)) {
    rodzaj = 'lek';
  } else if (/^WF\b/i.test(str)) {
    rodzaj = 'WF';
    przedmiot = 'WF';
  }

  przedmiot = cleanText(przedmiot.replace(/[-–,\s]+$/, ''));
  if (przedmiot.length > 0) {
    przedmiot = przedmiot.charAt(0).toUpperCase() + przedmiot.slice(1);
  }

  return {
    przedmiot,
    prowadzacy,
    rodzaj,
    grupa,
    sala,
    sposob,
    godzina: { od, do: doCzas },
    tydzien,
    uwagi,
  };
}

// ─── Format detection ─────────────────────────────────────────────────────────

/**
 * Heuristic: INF cells have newlines and an em-dash (—) separator.
 * MAT cells are padded with long whitespace runs.
 */
function detectFormat(rows: unknown[][]): 'inf' | 'mat' | 'unknown' {
  for (const row of rows) {
    for (const cell of row) {
      if (typeof cell !== 'string' || cell.length < 10) continue;
      if (cell.includes('\n') && /[—–]/.test(cell)) return 'inf';
      if (/\s{5,}/.test(cell) && /\d{1,2}[:.]\d{2}/.test(cell)) return 'mat';
    }
  }
  return 'unknown';
}

// ─── Header extraction ────────────────────────────────────────────────────────

function extractWydzialName(rows: unknown[][]): string {
  const cell = String(rows[0]?.[0] ?? rows[1]?.[0] ?? '');
  const parts = cell.split(/\s*[—–]\s*/);
  return parts[0].trim().replace(/^WYDZIAŁ\s+/i, 'Wydział ');
}

function inferBaseKierunek(rows: unknown[][], sourceFile?: string): string {
  const sFile = (sourceFile ?? '').toLowerCase();
  if (sFile.includes('stosowana')) return 'Matematyka Stosowana';
  if (sFile.includes('mat')) return 'Matematyka';
  if (sFile.includes('inf')) return 'Informatyka';

  // Check spreadsheet cells
  for (let r = 0; r < 12; r++) {
    const row = rows[r];
    if (!row) continue;
    for (const cell of row) {
      const s = String(cell ?? '').trim();
      if (/KIERUNEK\s+MATEMATYKA\s+STOSOWANA/i.test(s)) return 'Matematyka Stosowana';
      if (/KIERUNEK\s+MATEMATYKA/i.test(s)) return 'Matematyka';
      if (/KIERUNEK\s+INFORMATYKA/i.test(s)) return 'Informatyka';
    }
  }
  return 'Informatyka';
}

// ─── Oferty extraction ────────────────────────────────────────────────────────

interface OfertaBand {
  id: string;
  etykieta: string;
  stopien: number | null;
  semestr: number | null;
  kierunek: string | null;
  specjalnosc: string | null;
  startCol: number;
  endCol: number;
}

function extractOfertyBands(
  rows: unknown[][],
  format: 'inf' | 'mat' | 'unknown',
  baseKierunek: string,
  maxCol: number
): OfertaBand[] {
  if (format === 'inf') {
    const r4 = rows[4] || [];
    const bands: { startCol: number; rawLabel: string }[] = [];

    for (let c = 0; c < r4.length; c++) {
      const val = r4[c];
      if (typeof val === 'string' && val.trim()) {
        bands.push({ startCol: c, rawLabel: val.trim() });
      }
    }

    const result: OfertaBand[] = [];
    for (let i = 0; i < bands.length; i++) {
      const curr = bands[i];
      const next = bands[i + 1];
      let endCol = next ? next.startCol - 1 : maxCol;
      // Col 32-33 in INF is the Day/Hour header column for the 2nd section (II stopień)
      if (curr.startCol < 32 && endCol >= 32) {
        endCol = 31;
      }

      const label = curr.rawLabel;
      if (/ERASMUS/i.test(label)) {
        result.push({
          id: 'erasmus',
          etykieta: 'ERASMUS',
          stopien: null,
          semestr: null,
          kierunek: null,
          specjalnosc: null,
          startCol: curr.startCol,
          endCol,
        });
        continue;
      }

      let stopien: number | null = null;
      if (/II\s*st/i.test(label)) stopien = 2;
      else if (/I\s*st/i.test(label)) stopien = 1;

      let semestr: number | null = null;
      const semMatch = label.match(/sem\.?\s*(\d+)/i);
      if (semMatch) semestr = parseInt(semMatch[1], 10);

      let kierunek: string | null = baseKierunek;
      if (/\bCP\b/i.test(label)) {
        kierunek = 'Informatyka z Cyberpsychologią';
      }

      let specjalnosc: string | null = null;
      const specMatch = label.match(/\b(CY|DS|SIRR)\b/i);
      if (specMatch) {
        specjalnosc = specMatch[1].toUpperCase();
      }

      result.push({
        id: slugify(label),
        etykieta: label,
        stopien,
        semestr,
        kierunek,
        specjalnosc,
        startCol: curr.startCol,
        endCol,
      });
    }

    return result;
  }

  // MAT format: row 8 has stopień, row 9 or 10 has ROK
  let stopienRow = -1;
  let rokRow = -1;
  for (let r = 0; r < 12; r++) {
    const row = rows[r] || [];
    if (row.some((c) => typeof c === 'string' && /stopień/i.test(c))) {
      stopienRow = r;
    }
    if (row.some((c) => typeof c === 'string' && /ROK\s+[IV]+/i.test(c))) {
      rokRow = r;
    }
  }

  const stopienByCol: number[] = [];
  let currStopien = 1;
  const sRow = rows[stopienRow] || [];
  for (let c = 2; c <= maxCol; c++) {
    const val = sRow[c];
    if (typeof val === 'string') {
      if (/II\s*st/i.test(val)) currStopien = 2;
      else if (/I\s*st/i.test(val)) currStopien = 1;
    }
    stopienByCol[c] = currStopien;
  }

  const rRow = rows[rokRow] || [];
  const matBands: { startCol: number; rawRok: string; stopien: number }[] = [];
  for (let c = 2; c <= maxCol; c++) {
    const val = rRow[c];
    if (typeof val === 'string' && /ROK\s+[IV]+/i.test(val)) {
      matBands.push({ startCol: c, rawRok: cleanText(val), stopien: stopienByCol[c] });
    }
  }

  const romanToSemestr: Record<string, number> = {
    I: 1,
    II: 3,
    III: 5,
    IV: 7,
  };

  return matBands.map((b, i) => {
    const endCol = matBands[i + 1] ? matBands[i + 1].startCol - 1 : maxCol;
    const m = b.rawRok.match(/ROK\s+([IV]+)/i);
    const roman = m ? m[1].toUpperCase() : 'I';
    const semestr = romanToSemestr[roman] || 1;
    const stPrefix = b.stopien === 2 ? 'II st.' : 'I st.';
    const etykieta = `${stPrefix} ${b.rawRok}`;
    const id = slugify(`${stPrefix}-${b.rawRok}`);

    return {
      id,
      etykieta,
      stopien: b.stopien,
      semestr,
      kierunek: baseKierunek,
      specjalnosc: null,
      startCol: b.startCol,
      endCol,
    };
  });
}

// ─── Day-block extraction ─────────────────────────────────────────────────────

interface DayBoundary {
  day: string;
  startRow: number;
}

function findDayBoundaries(rows: unknown[][]): DayBoundary[] {
  const boundaries: DayBoundary[] = [];
  rows.forEach((row, r) => {
    if (!row) return;
    const cell0 = String(row[0] ?? '').trim();
    if (!DAYS_PL.includes(cell0)) return;
    const prev = boundaries[boundaries.length - 1];
    if (prev && prev.startRow >= r - 2 && prev.day === cell0) return;
    boundaries.push({ day: cell0, startRow: r });
  });
  return boundaries;
}

// ─── Main structured parser ───────────────────────────────────────────────────

/**
 * Parses raw XLSX/XLS rows into a structured plan JSON tree partitioned by oferty.
 *
 * @param input - ArrayBuffer, Uint8Array, or base64 string as returned by readPickedFileBytes
 * @param sourceFile - optional original filename, used for kierunek inference and _meta
 */
export function parsePlanToStructuredJson(
  input: ArrayBuffer | Uint8Array | string,
  sourceFile?: string
): StructuredPlan {
  const isBase64 = typeof input === 'string';
  const wb = isBase64
    ? XLSX.read(input, { type: 'base64' })
    : XLSX.read(input, { type: 'array' });

  const sheetName = wb.SheetNames[0];
  const sheet = wb.Sheets[sheetName];
  const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1 });

  const format = detectFormat(rows);
  const wydzialNazwa = extractWydzialName(rows);
  const baseKierunek = inferBaseKierunek(rows, sourceFile);

  const dayBoundaries = findDayBoundaries(rows);

  // Group header row sits immediately above the first day boundary
  const firstDayRow = dayBoundaries[0]?.startRow ?? (format === 'mat' ? 11 : 6);
  const groupHeaderRow = Math.max(0, firstDayRow - 1);
  const rawGroupHeaders: string[] = (rows[groupHeaderRow] ?? []).map((c) => cleanText(String(c ?? '')));

  // Forward fill group headers across merged column spans
  const groupHeaders: string[] = [];
  let lastGroup = '';
  for (let c = 0; c < rawGroupHeaders.length; c++) {
    if (rawGroupHeaders[c]) lastGroup = rawGroupHeaders[c];
    groupHeaders[c] = lastGroup;
  }

  const maxDataCol = groupHeaders.length - 1;
  const ofertaBands = extractOfertyBands(rows, format, baseKierunek, maxDataCol);

  // Initialize per-oferta, per-day plan map
  const ofertyPlanMap = new Map<string, Map<string, ParsedZajecia[]>>();
  ofertaBands.forEach((band) => {
    ofertyPlanMap.set(band.id, new Map());
  });

  let totalZajecia = 0;

  for (let i = 0; i < dayBoundaries.length; i++) {
    const { day, startRow } = dayBoundaries[i];
    const nextDayRow = dayBoundaries[i + 1]?.startRow;
    const maxDaySpan = format === 'mat' ? 60 : 70;
    const endRow = nextDayRow ?? Math.min(rows.length, startRow + maxDaySpan);
    const dayId = DAY_ID[day] ?? day.toLowerCase();

    for (let r = startRow; r < endRow; r++) {
      const row = rows[r] as (string | undefined)[] | undefined;
      if (!row) continue;

      const c0 = String(row[0] ?? '').trim();
      if (LEGEND_PATTERN.test(c0)) break;

      for (const band of ofertaBands) {
        const bandPlan = ofertyPlanMap.get(band.id)!;
        if (!bandPlan.has(dayId)) {
          bandPlan.set(dayId, []);
        }
        const zajList = bandPlan.get(dayId)!;

        for (let c = band.startCol; c <= band.endCol; c++) {
          const cell = row[c];
          if (typeof cell !== 'string' || !cell.trim()) continue;

          const parts = format === 'inf' ? cell.split('\n\n') : [cell];

          for (const part of parts) {
            const colGroup = groupHeaders[c] || null;
            const parsed =
              format === 'mat'
                ? parseMatCell(part.trim(), colGroup)
                : parseInfCell(part.trim(), colGroup);
            if (!parsed) continue;

            zajList.push(parsed);
            totalZajecia++;
          }
        }
      }
    }
  }

  const oferty: ParsedOferta[] = ofertaBands.map((band) => {
    const bandPlan = ofertyPlanMap.get(band.id)!;
    const plan: ParsedDzien[] = [...bandPlan.entries()]
      .filter(([, zajecia]) => zajecia.length > 0)
      .map(([dzien, zajecia]) => ({ dzien, zajecia }));

    return {
      id: band.id,
      etykieta: band.etykieta,
      stopien: band.stopien,
      semestr: band.semestr,
      kierunek: band.kierunek,
      specjalnosc: band.specjalnosc,
      plan,
    };
  });

  return {
    wydzial: {
      nazwa: wydzialNazwa,
      oferty,
    },
    _meta: {
      sourceFile,
      parsedAt: new Date().toISOString(),
      totalZajecia,
      formatDetected: format,
    },
  };
}
