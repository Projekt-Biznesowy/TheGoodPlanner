import { createHash } from 'node:crypto';

export type Recurrence = 'WEEKLY' | 'WEEK_A' | 'WEEK_B' | 'SELECTED_DATES';
export type DeliveryMode = 'IN_PERSON' | 'ONLINE';
export type OccurrenceStatus = 'SCHEDULED' | 'CHANGED' | 'CANCELLED';
export type ChangeKind = 'CANCELLATION' | 'ROOM_CHANGE' | 'TIME_CHANGE' | 'EXTRA_CLASS';
export type ChangeScope = 'OCCURRENCE' | 'SERIES';

export interface SemesterDayOff {
  date: string;
  label: string;
}

export interface SemesterCalendar {
  startDate: string;
  endDate: string;
  weekAStart: string;
  daysOff: SemesterDayOff[];
}

export interface DateRange {
  from: string;
  to: string;
}

export interface SeriesRecord {
  id: string;
  subjectName: string;
  subjectCode: string;
  classType: string;
  weekday: number;
  startTime: string;
  endTime: string;
  roomCode: string | null;
  lecturerName: string | null;
  deliveryMode: DeliveryMode;
  recurrence: Recurrence;
  recurrenceNote: string | null;
  teamsLink: string | null;
  groupLabel: string;
}

export interface OccurrenceRecord {
  id: string;
  classSeriesId: string;
  date: string;
  startTime: string;
  endTime: string;
  roomCode: string | null;
  deliveryMode: DeliveryMode;
  status: OccurrenceStatus;
  teamsLink: string | null;
}

export interface ChangeNoticeRecord {
  id: string;
  kind: ChangeKind;
  scope: ChangeScope;
  classOccurrenceId: string | null;
  classSeriesId: string | null;
  newRoomCode: string | null;
  newDate: string | null;
  newStartTime: string | null;
  newEndTime: string | null;
  comment: string | null;
  createdAt: string;
}

export interface PlanOccurrence {
  id: string;
  seriesId: string;
  date: string;
  weekday: number;
  startTime: string;
  endTime: string;
  kind: string;
  subjectName: string;
  subjectCode: string;
  roomCode: string;
  lecturerName: string;
  deliveryMode: DeliveryMode;
  recurrence: Recurrence;
  status: OccurrenceStatus;
  teamsLink: string | null;
  groupLabel: string;
  changeNotice: {
    id: string;
    kind: ChangeKind;
    scope: ChangeScope;
    comment: string | null;
  } | null;
}

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MS_PER_DAY = 86_400_000;

export function parseIsoDate(value: string): Date | null {
  if (!ISO_DATE_RE.test(value)) return null;
  const [y, m, d] = value.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  if (
    date.getUTCFullYear() !== y ||
    date.getUTCMonth() !== m - 1 ||
    date.getUTCDate() !== d
  ) {
    return null;
  }
  return date;
}

export function formatIsoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function addIsoDays(value: string, days: number): string {
  const parsed = parseIsoDate(value);
  if (!parsed) {
    throw new Error(`Invalid ISO date: ${value}`);
  }
  parsed.setUTCDate(parsed.getUTCDate() + days);
  return formatIsoDate(parsed);
}

export function isoWeekday(value: string): number {
  const parsed = parseIsoDate(value);
  if (!parsed) {
    throw new Error(`Invalid ISO date: ${value}`);
  }
  const day = parsed.getUTCDay();
  return day === 0 ? 7 : day;
}

export function mondayOfWeek(value: string): string {
  const wd = isoWeekday(value);
  return addIsoDays(value, -(wd - 1));
}

export function weekParity(dateStr: string, weekAStartStr: string): 'A' | 'B' {
  const dateMonday = parseIsoDate(mondayOfWeek(dateStr));
  const weekAMonday = parseIsoDate(mondayOfWeek(weekAStartStr));
  if (!dateMonday || !weekAMonday) {
    throw new Error('Invalid date for weekParity');
  }
  const diffDays = Math.round((dateMonday.getTime() - weekAMonday.getTime()) / MS_PER_DAY);
  const weekOffset = Math.round(diffDays / 7);
  return ((weekOffset % 2) + 2) % 2 === 0 ? 'A' : 'B';
}

export function syntheticOccurrenceId(seriesId: string, date: string): string {
  const hex = createHash('sha256')
    .update(`${seriesId}:${date}`)
    .digest('hex')
    .slice(0, 32);
  // Format as a deterministic v4-like UUID
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

export function parseSelectedDates(
  note: string | null,
  startDate: string,
  endDate: string,
): string[] {
  if (!note) return [];
  const found = new Set<string>();

  const isoMatches = note.match(/\b\d{4}-\d{2}-\d{2}\b/g) ?? [];
  for (const m of isoMatches) {
    if (parseIsoDate(m) && m >= startDate && m <= endDate) {
      found.add(m);
    }
  }

  const fullPlMatches = note.match(/\b\d{1,2}\.\d{1,2}\.\d{4}\b/g) ?? [];
  for (const m of fullPlMatches) {
    const [d, mo, y] = m.split('.').map(Number);
    const iso = `${String(y).padStart(4, '0')}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    if (parseIsoDate(iso) && iso >= startDate && iso <= endDate) {
      found.add(iso);
    }
  }

  // Strip room numbers (e.g. "s. 2.11") and dotted time ranges (e.g. "10.15-11.45")
  // before scanning short DD.MM dates.
  const cleanedNote = note
    .replace(/\b(?:s\.|sala)\s*\d{1,2}\.\d{1,2}\b/gi, ' ')
    .replace(/\b\d{1,2}\.\d{2}\s*[-–]\s*\d{1,2}\.\d{2}\b/g, ' ');

  // Short DD.MM dates (not already part of DD.MM.YY / DD.MM.YYYY or dotted numbers)
  const shortPlRe = /(?<!\d\.)\b(\d{1,2})\.(\d{1,2})\b(?!\.\d{2,4})/g;
  const startYear = Number(startDate.slice(0, 4));
  const endYear = Number(endDate.slice(0, 4));
  let match: RegExpExecArray | null;
  while ((match = shortPlRe.exec(cleanedNote)) !== null) {
    const d = Number(match[1]);
    const mo = Number(match[2]);
    for (let y = startYear; y <= endYear; y += 1) {
      const iso = `${String(y).padStart(4, '0')}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      if (parseIsoDate(iso) && iso >= startDate && iso <= endDate) {
        found.add(iso);
      }
    }
  }

  return [...found].sort();
}

export function expandSeriesDates(
  series: Pick<SeriesRecord, 'weekday' | 'recurrence' | 'recurrenceNote'>,
  calendar: Pick<SemesterCalendar, 'startDate' | 'endDate' | 'weekAStart'>,
  daysOffSet: ReadonlySet<string>,
  range?: DateRange,
): string[] {
  const effectiveFrom =
    range && range.from > calendar.startDate ? range.from : calendar.startDate;
  const effectiveTo =
    range && range.to < calendar.endDate ? range.to : calendar.endDate;

  if (effectiveFrom > effectiveTo) return [];

  if (series.recurrence === 'SELECTED_DATES') {
    return parseSelectedDates(series.recurrenceNote, calendar.startDate, calendar.endDate).filter(
      (d) => d >= effectiveFrom && d <= effectiveTo && !daysOffSet.has(d),
    );
  }

  const startWd = isoWeekday(calendar.startDate);
  const delta = (series.weekday - startWd + 7) % 7;
  let current = addIsoDays(calendar.startDate, delta);
  let candidates: string[] = [];

  while (current <= calendar.endDate) {
    if (!daysOffSet.has(current)) {
      candidates.push(current);
    }
    current = addIsoDays(current, 7);
  }

  const note = series.recurrenceNote ?? '';
  const startAnchorMatch = note.match(/\bod\s+(\d{1,2}\.\d{1,2}(?:\.\d{4})?|\d{4}-\d{2}-\d{2})/i);
  if (startAnchorMatch) {
    const parsedAnchors = parseSelectedDates(
      startAnchorMatch[1],
      calendar.startDate,
      calendar.endDate,
    );
    const anchorDate = parsedAnchors[0];
    if (anchorDate) {
      candidates = candidates.filter((d) => d >= anchorDate);
      if (
        series.recurrence === 'WEEK_A' ||
        series.recurrence === 'WEEK_B' ||
        /co\s+2\s+tygodni|zamienn?ie/i.test(note)
      ) {
        candidates = candidates.filter((d) => weekParity(d, anchorDate) === 'A');
      }
    }
  } else if (series.recurrence === 'WEEK_A' || series.recurrence === 'WEEK_B') {
    const expectedParity = series.recurrence === 'WEEK_A' ? 'A' : 'B';
    candidates = candidates.filter(
      (d) => weekParity(d, calendar.weekAStart) === expectedParity,
    );
  }

  if (/\bII\s+połow/i.test(note)) {
    candidates = candidates.slice(Math.floor(candidates.length / 2));
  } else if (/\bI\s+połow/i.test(note)) {
    candidates = candidates.slice(0, Math.ceil(candidates.length / 2));
  }

  const excludedMatch = note.match(/\bbez\s+(.+)$/i);
  if (excludedMatch) {
    const excluded = new Set(
      parseSelectedDates(excludedMatch[1], calendar.startDate, calendar.endDate),
    );
    candidates = candidates.filter((d) => !excluded.has(d));
  }

  return candidates.filter((d) => d >= effectiveFrom && d <= effectiveTo);
}

function normalizeTime(value: string): string {
  return value.slice(0, 5);
}

function resolveRoomCode(roomCode: string | null, deliveryMode: DeliveryMode): string {
  if (roomCode && roomCode.trim().length > 0) return roomCode;
  return deliveryMode === 'ONLINE' ? 'Zdalnie' : '—';
}

function applyRoomOverride(
  roomCode: string,
  deliveryMode: DeliveryMode,
  newRoomCode: string | null,
): { roomCode: string; deliveryMode: DeliveryMode } {
  if (!newRoomCode || newRoomCode.trim().length === 0) {
    return { roomCode, deliveryMode };
  }
  if (/^(?:zdalnie|online)$/i.test(newRoomCode.trim())) {
    return { roomCode: 'Zdalnie', deliveryMode: 'ONLINE' };
  }
  return { roomCode: newRoomCode, deliveryMode: 'IN_PERSON' };
}

function applyNotice(
  occ: PlanOccurrence,
  notice: ChangeNoticeRecord,
): PlanOccurrence {
  let status: OccurrenceStatus = occ.status;
  let roomCode = occ.roomCode;
  let deliveryMode = occ.deliveryMode;
  let startTime = occ.startTime;
  let endTime = occ.endTime;
  let date = occ.date;
  let weekday = occ.weekday;

  if (notice.kind === 'CANCELLATION') {
    status = 'CANCELLED';
  } else if (
    notice.kind === 'ROOM_CHANGE' ||
    notice.kind === 'TIME_CHANGE' ||
    notice.kind === 'EXTRA_CLASS'
  ) {
    if (occ.status === 'CANCELLED') {
      if (occ.changeNotice?.scope === 'SERIES' && notice.scope === 'OCCURRENCE') {
        status = 'CHANGED';
      } else {
        return occ;
      }
    } else {
      status = 'CHANGED';
    }

    if (notice.kind === 'ROOM_CHANGE') {
      ({ roomCode, deliveryMode } = applyRoomOverride(roomCode, deliveryMode, notice.newRoomCode));
    } else {
      if (notice.newStartTime) startTime = normalizeTime(notice.newStartTime);
      if (notice.newEndTime) endTime = normalizeTime(notice.newEndTime);
      ({ roomCode, deliveryMode } = applyRoomOverride(roomCode, deliveryMode, notice.newRoomCode));
      if (notice.scope === 'OCCURRENCE' && notice.newDate) {
        date = notice.newDate;
        weekday = isoWeekday(notice.newDate);
      }
    }
  }

  return {
    ...occ,
    date,
    weekday,
    startTime,
    endTime,
    roomCode,
    deliveryMode,
    status,
    changeNotice: {
      id: notice.id,
      kind: notice.kind,
      scope: notice.scope,
      comment: notice.comment,
    },
  };
}

export function buildEffectiveOccurrences(input: {
  seriesList: readonly SeriesRecord[];
  occurrenceRows: readonly OccurrenceRecord[];
  changeNotices: readonly ChangeNoticeRecord[];
  calendar: SemesterCalendar;
  range?: DateRange;
}): PlanOccurrence[] {
  const { seriesList, occurrenceRows, changeNotices, calendar, range } = input;
  const daysOffSet = new Set(calendar.daysOff.map((d) => d.date));

  const effectiveFrom =
    range && range.from > calendar.startDate ? range.from : calendar.startDate;
  const effectiveTo =
    range && range.to < calendar.endDate ? range.to : calendar.endDate;

  const seriesById = new Map<string, SeriesRecord>();
  for (const s of seriesList) {
    seriesById.set(s.id, s);
  }

  const occBySeriesAndDate = new Map<string, OccurrenceRecord[]>();
  for (const row of occurrenceRows) {
    const key = `${row.classSeriesId}:${row.date}`;
    const list = occBySeriesAndDate.get(key);
    if (list) {
      list.push(row);
    } else {
      occBySeriesAndDate.set(key, [row]);
    }
  }

  const seriesNoticeMap = new Map<string, ChangeNoticeRecord[]>();
  const occNoticeMap = new Map<string, ChangeNoticeRecord[]>();
  const sortedNotices = [...changeNotices].sort((a, b) => {
    if (a.createdAt !== b.createdAt) return a.createdAt < b.createdAt ? -1 : 1;
    if (a.id !== b.id) return a.id < b.id ? -1 : 1;
    return 0;
  });
  for (const notice of sortedNotices) {
    if (notice.scope === 'SERIES' && notice.classSeriesId) {
      const list = seriesNoticeMap.get(notice.classSeriesId);
      if (list) list.push(notice);
      else seriesNoticeMap.set(notice.classSeriesId, [notice]);
    } else if (notice.scope === 'OCCURRENCE' && notice.classOccurrenceId) {
      const list = occNoticeMap.get(notice.classOccurrenceId);
      if (list) list.push(notice);
      else occNoticeMap.set(notice.classOccurrenceId, [notice]);
    }
  }

  const movedWeeksBySeries = new Map<string, Set<string>>();
  for (const row of occurrenceRows) {
    const series = seriesById.get(row.classSeriesId);
    if (!series) continue;
    if (isoWeekday(row.date) === series.weekday) continue;
    const rowNotices = occNoticeMap.get(row.id) ?? [];
    const hasTimeMoveNotice = rowNotices.some(
      (n) => n.kind === 'TIME_CHANGE' && n.newDate === row.date,
    );
    if (row.status === 'CHANGED' || hasTimeMoveNotice) {
      let weeks = movedWeeksBySeries.get(series.id);
      if (!weeks) {
        weeks = new Set<string>();
        movedWeeksBySeries.set(series.id, weeks);
      }
      weeks.add(mondayOfWeek(row.date));
    }
  }

  const emittedRowIds = new Set<string>();
  const result: PlanOccurrence[] = [];

  const emit = (series: SeriesRecord, date: string, row?: OccurrenceRecord) => {
    const id = row ? row.id : syntheticOccurrenceId(series.id, date);
    const deliveryMode = row ? row.deliveryMode : series.deliveryMode;
    let occ: PlanOccurrence = {
      id,
      seriesId: series.id,
      date,
      weekday: isoWeekday(date),
      startTime: normalizeTime(row ? row.startTime : series.startTime),
      endTime: normalizeTime(row ? row.endTime : series.endTime),
      kind: series.classType,
      subjectName: series.subjectName,
      subjectCode: series.subjectCode,
      roomCode: resolveRoomCode(row ? row.roomCode : series.roomCode, deliveryMode),
      lecturerName: series.lecturerName ?? '',
      deliveryMode,
      recurrence: series.recurrence,
      status: row ? row.status : 'SCHEDULED',
      teamsLink: row?.teamsLink ?? series.teamsLink,
      groupLabel: series.groupLabel,
      changeNotice: null,
    };

    for (const seriesNotice of seriesNoticeMap.get(series.id) ?? []) {
      occ = applyNotice(occ, seriesNotice);
    }
    if (row) {
      for (const occNotice of occNoticeMap.get(row.id) ?? []) {
        occ = applyNotice(occ, occNotice);
      }
    }

    if (daysOffSet.has(occ.date)) return;
    if (occ.date < effectiveFrom || occ.date > effectiveTo) return;

    result.push(occ);
  };

  for (const series of seriesList) {
    const dates = expandSeriesDates(series, calendar, daysOffSet, range);
    for (const date of dates) {
      const key = `${series.id}:${date}`;
      const rowsForDate = occBySeriesAndDate.get(key);
      if (rowsForDate && rowsForDate.length > 0) {
        for (const row of rowsForDate) {
          emittedRowIds.add(row.id);
          emit(series, date, row);
        }
      } else {
        if (movedWeeksBySeries.get(series.id)?.has(mondayOfWeek(date))) {
          continue;
        }
        emit(series, date);
      }
    }
  }

  for (const row of occurrenceRows) {
    if (emittedRowIds.has(row.id)) continue;
    const series = seriesById.get(row.classSeriesId);
    if (!series) continue;
    const hasOccNotice = (occNoticeMap.get(row.id)?.length ?? 0) > 0;
    if (
      row.status === 'SCHEDULED' &&
      series.recurrence !== 'SELECTED_DATES' &&
      !hasOccNotice
    ) {
      continue;
    }
    emittedRowIds.add(row.id);
    emit(series, row.date, row);
  }

  result.sort((a, b) => {
    if (a.date !== b.date) return a.date < b.date ? -1 : 1;
    if (a.startTime !== b.startTime) return a.startTime < b.startTime ? -1 : 1;
    if (a.subjectName !== b.subjectName) return a.subjectName.localeCompare(b.subjectName);
    return a.groupLabel.localeCompare(b.groupLabel);
  });

  return result;
}
