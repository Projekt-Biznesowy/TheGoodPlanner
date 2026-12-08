import type { ParsedOferta, ParsedZajecia } from '@/data/plan-parser';

/**
 * One class of a plan band (a cohort) as written in the PK plan file: a cell of the parsed plan with its weekday.
 * Used to build the plan-classes mock from the plan files; the plan import on the backend does the same job.
 */
export interface PlanFileClass {
  /** 0 = Monday … 4 = Friday. */
  day: number;
  subject: string;
  /** Empty when the cell names no lecturer. */
  lecturer: string;
  /** Kind as written in the plan: "W", "C", "L", "P", "W/C", "ćw", "lab", "lek", "sem", "WF"… */
  kind: string;
  /** Group as written in the plan, e.g. "GL3", "C2 (GL3+GL4)", "cały rocznik / wskazani uczestnicy"; null when the cell has none. */
  group: string | null;
  /** Room as written in the plan, e.g. "131", "L1"; null for online classes. */
  room: string | null;
  online: boolean;
  /** "07:30" */
  start: string;
  end: string;
  /** Week marker as written in the plan: "co tydz.", "A", "B; bez 13.10, 20.10", "12.11, 19.11"… */
  week: string | null;
  remarks: string | null;
}

const WEEKDAYS: Record<string, number> = {
  poniedzialek: 0,
  wtorek: 1,
  sroda: 2,
  czwartek: 3,
  piatek: 4,
};

function toClass(day: number, cell: ParsedZajecia): PlanFileClass {
  return {
    day,
    subject: cell.przedmiot,
    lecturer: cell.prowadzacy ?? '',
    kind: cell.rodzaj,
    group: cell.grupa,
    room: cell.sala,
    online: cell.sposob === 'online',
    start: cell.godzina.od ?? '',
    end: cell.godzina.do ?? '',
    week: cell.tydzien,
    remarks: cell.uwagi,
  };
}

/** Classes of one plan band, Monday to Friday in file order; a cell repeated word for word on the same day is kept once. */
export function classesFromOferta(oferta: ParsedOferta): PlanFileClass[] {
  const seen = new Set<string>();
  const classes: PlanFileClass[] = [];
  for (const planDay of oferta.plan) {
    const day = WEEKDAYS[planDay.dzien];
    if (day === undefined) {
      continue;
    }
    for (const cell of planDay.zajecia) {
      const item = toClass(day, cell);
      const key = JSON.stringify(item);
      if (!seen.has(key)) {
        seen.add(key);
        classes.push(item);
      }
    }
  }
  return classes;
}
