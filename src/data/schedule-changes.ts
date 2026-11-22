import type { ChangeKind, ScheduleClassItem, ScheduleDay } from '@/data/mock-schedule';

export type { ChangeKind };

/** A lecturer's change notice, as submitted on the "Zgłoś zmianę" screen. */
export interface ChangeNotice {
  /** Id of the class in the student's plan (mock-schedule ids such as `mon-2`). */
  classId: string;
  kind: ChangeKind;
  /** "Tylko 9.11" or "Cała seria od 9.11"; the mock plan has one week, so both act the same. */
  scope: 'termin' | 'seria';
  room?: string;
  dayId?: string;
  startTime?: string;
  comment?: string;
}

/** Minutes after midnight for times written as `H:MM` or `HH:MM`. */
export function toMinutes(time: string): number {
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
}

function fromMinutes(total: number): string {
  const hours = Math.floor(total / 60);
  const minutes = total % 60;
  return `${hours}:${minutes.toString().padStart(2, '0')}`;
}

/** Mock rooms read "s. 2.14"; the form takes a bare "3.12". Named rooms ("aula A-1") stay as they are. */
function toPlanRoom(room: string): string {
  const trimmed = room.trim();
  return /^\d/.test(trimmed) ? `s. ${trimmed}` : trimmed;
}

/** The "Sala zmieniona" badge shows bare room numbers, as in the prototype. */
function bareRoom(room: string): string {
  return room.replace(/^s\.\s*/, '');
}

function sortByStart(classes: ScheduleClassItem[]): ScheduleClassItem[] {
  return [...classes].sort((a, b) => toMinutes(a.startTime) - toMinutes(b.startTime));
}

function findClass(days: ScheduleDay[], classId: string) {
  for (const day of days) {
    const found = day.classes.find((c) => c.id === classId);
    if (found) {
      return { day, item: found };
    }
  }
  return null;
}

function shiftedTimes(item: ScheduleClassItem, startTime: string) {
  const duration = toMinutes(item.endTime) - toMinutes(item.startTime);
  return { startTime, endTime: fromMinutes(toMinutes(startTime) + duration) };
}

/** Returns a new plan with the notice applied; the input is never mutated. */
export function applyChange(days: ScheduleDay[], notice: ChangeNotice): ScheduleDay[] {
  const found = findClass(days, notice.classId);
  if (!found) {
    return days;
  }
  const { day: sourceDay, item } = found;

  const updateItem = (patch: Partial<ScheduleClassItem>) =>
    days.map((d) =>
      d.id === sourceDay.id
        ? { ...d, classes: d.classes.map((c) => (c.id === item.id ? { ...c, ...patch } : c)) }
        : d,
    );

  switch (notice.kind) {
    case 'sala': {
      const room = notice.room ? toPlanRoom(notice.room) : item.room;
      return updateItem({
        room,
        changeKind: 'sala',
        changeNotice: `Sala zmieniona: ${bareRoom(item.room)} → ${bareRoom(room)}`,
      });
    }
    case 'odwolanie':
      return updateItem({ cancelled: true, changeKind: 'odwolanie', changeNotice: 'Odwołane przez prowadzącego' });
    case 'termin': {
      const targetDayId = notice.dayId ?? sourceDay.id;
      const moved: ScheduleClassItem = {
        ...item,
        ...shiftedTimes(item, notice.startTime ?? item.startTime),
        changeKind: 'termin',
        changeNotice: `Przeniesione z ${item.startTime}`,
      };
      return days.map((d) => {
        let classes = d.id === sourceDay.id ? d.classes.filter((c) => c.id !== item.id) : d.classes;
        if (d.id === targetDayId) {
          classes = sortByStart([...classes, moved]);
        }
        return classes === d.classes ? d : { ...d, classes };
      });
    }
    case 'dodatkowe': {
      const targetDayId = notice.dayId ?? sourceDay.id;
      const extra: ScheduleClassItem = {
        ...item,
        id: `${item.id}-extra-${targetDayId}-${notice.startTime ?? item.startTime}`,
        ...shiftedTimes(item, notice.startTime ?? item.startTime),
        room: notice.room ? toPlanRoom(notice.room) : item.room,
        changeKind: 'dodatkowe',
        changeNotice: 'Zajęcia dodatkowe',
        cancelled: false,
      };
      return days.map((d) => (d.id === targetDayId ? { ...d, classes: sortByStart([...d.classes, extra]) } : d));
    }
  }
}
