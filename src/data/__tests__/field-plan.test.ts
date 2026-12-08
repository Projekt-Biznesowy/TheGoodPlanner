import { describe, expect, test } from '@jest/globals';

import {
  buildFieldPlan,
  classesForDay,
  EMPTY_FILTERS,
  fieldCountLabel,
  filterFieldClasses,
  filterOptions,
  hasActiveFilter,
  INITIAL_FILTERS,
  matchesFilters,
  mergeAddedIntoDays,
  resultMeta,
  roomCode,
  sameFilters,
  tabCardMeta,
  tabLabel,
} from '@/data/field-plan';
import { SCHEDULE_DAYS, type ScheduleDay } from '@/data/mock-schedule';
import type { FieldClass } from '@/services/field-plan-types';

const otherLab: FieldClass = {
  id: 'field-gl2-l5-db',
  dayId: 'tue-10',
  startTime: '12:15',
  endTime: '13:45',
  kind: 'lab',
  title: 'Bazy danych',
  room: 's. 2.14',
  roomCode: '2.14',
  lecturer: 'dr Anna Nowak',
  groupLabel: 'GL2 · L5',
  deanGroups: ['GL2'],
  mine: false,
};

const otherProject: FieldClass = {
  ...otherLab,
  id: 'field-gl3-p2-io',
  dayId: 'thu-12',
  startTime: '14:00',
  endTime: '15:30',
  kind: 'project',
  title: 'Inżynieria oprogramowania',
  room: 's. 2.02',
  roomCode: '2.02',
  lecturer: 'dr Ewa Mazur',
  groupLabel: 'GL3 · P2',
  deanGroups: ['GL3'],
};

const KIND_LABELS = { lecture: 'WYK', exercise: 'ĆW', lab: 'LAB', project: 'PROJ', language: 'LEK' } as const;

const plan = () => buildFieldPlan(SCHEDULE_DAYS, [otherLab]);
const byId = (items: FieldClass[], id: string) => items.find((item) => item.id === id)!;

describe('roomCode', () => {
  test('drops the room prefix', () => {
    expect(roomCode('s. 2.14')).toBe('2.14');
    expect(roomCode('aula A-1')).toBe('A-1');
  });
});

describe('buildFieldPlan', () => {
  test('adds the student classes with their groups to the other classes', () => {
    const items = plan();

    expect(items).toHaveLength(15);
    expect(byId(items, 'mon-2')).toMatchObject({ mine: true, groupLabel: 'GL1 · L3', deanGroups: ['GL1'], roomCode: '2.14' });
    expect(byId(items, 'mon-1')).toMatchObject({ groupLabel: 'GL1–GL3', deanGroups: ['GL1', 'GL2', 'GL3'] });
    expect(byId(items, 'mon-3')).toMatchObject({ groupLabel: 'GL1 · C2' });
    expect(byId(items, 'field-gl2-l5-db').mine).toBe(false);
  });

  test('orders the classes by day and then by time', () => {
    const ids = plan().map((item) => item.id);
    expect(ids.indexOf('mon-4')).toBeLessThan(ids.indexOf('tue-1'));
    expect(ids.indexOf('tue-3')).toBeLessThan(ids.indexOf('field-gl2-l5-db'));
  });

  test('a class with the id of a student class appears once', () => {
    const duplicate: FieldClass = { ...otherLab, id: 'mon-2' };
    expect(buildFieldPlan(SCHEDULE_DAYS, [duplicate]).filter((item) => item.id === 'mon-2')).toHaveLength(1);
  });

  test('a lecturer change in the student plan shows in the field plan and its filters', () => {
    const changed: ScheduleDay[] = SCHEDULE_DAYS.map((day) => ({
      ...day,
      classes: day.classes.map((item) => (item.id === 'mon-2' ? { ...item, room: 's. 3.12' } : item)),
    }));
    const items = buildFieldPlan(changed, []);

    expect(byId(items, 'mon-2').roomCode).toBe('3.12');
    expect(filterFieldClasses(items, { ...EMPTY_FILTERS, room: '3.12' }).map((item) => item.id)).toEqual(['mon-2']);
  });
});

describe('matchesFilters', () => {
  const items = plan();

  test('a dean group matches its lectures and its subgroups only', () => {
    const gl2 = { ...EMPTY_FILTERS, group: 'GL2' };
    expect(matchesFilters(byId(items, 'mon-1'), gl2)).toBe(true);
    expect(matchesFilters(otherLab, gl2)).toBe(true);
    expect(matchesFilters(byId(items, 'mon-2'), gl2)).toBe(false);
  });

  test('lecturer, room and type filter on their own', () => {
    expect(matchesFilters(byId(items, 'mon-2'), { ...EMPTY_FILTERS, lecturer: 'dr Anna Nowak' })).toBe(true);
    expect(matchesFilters(byId(items, 'mon-1'), { ...EMPTY_FILTERS, lecturer: 'dr Anna Nowak' })).toBe(false);
    expect(matchesFilters(byId(items, 'mon-1'), { ...EMPTY_FILTERS, room: 'A-1' })).toBe(true);
    expect(matchesFilters(byId(items, 'mon-1'), { ...EMPTY_FILTERS, kind: 'lab' })).toBe(false);
  });

  test('filters combine and the empty filters let everything through', () => {
    expect(filterFieldClasses(items, INITIAL_FILTERS).map((item) => item.id)).toEqual([
      'mon-2',
      'mon-4',
      'field-gl2-l5-db',
      'wed-1',
      'fri-2',
    ]);
    expect(filterFieldClasses(items, { ...INITIAL_FILTERS, kind: 'lab' })).toHaveLength(3);
    expect(filterFieldClasses(items, EMPTY_FILTERS)).toHaveLength(15);
  });
});

describe('filterOptions', () => {
  test('lists the groups, sorted lecturers and rooms and the present types', () => {
    const options = filterOptions(buildFieldPlan(SCHEDULE_DAYS, [otherLab, otherProject]));

    expect(options.group).toEqual(['GL1', 'GL2', 'GL3']);
    expect(options.kind).toEqual(['lecture', 'exercise', 'lab', 'project']);
    expect(options.room).toEqual([...options.room].sort((a, b) => a.localeCompare(b, 'pl', { numeric: true })));
    expect(options.room).toContain('A-1');
    expect(options.lecturer).toEqual([...options.lecturer].sort((a, b) => a.localeCompare(b, 'pl')));
    expect(options.lecturer).toContain('dr Ewa Mazur');
  });
});

describe('labels', () => {
  test('the counter uses the Polish plural of zajęcia', () => {
    expect(fieldCountLabel(1)).toBe('1 zajęcia w planie kierunku');
    expect(fieldCountLabel(2)).toBe('2 zajęcia w planie kierunku');
    expect(fieldCountLabel(5)).toBe('5 zajęć w planie kierunku');
    expect(fieldCountLabel(12)).toBe('12 zajęć w planie kierunku');
    expect(fieldCountLabel(22)).toBe('22 zajęcia w planie kierunku');
  });

  test('a tab is named after its active filters', () => {
    expect(tabLabel({ ...EMPTY_FILTERS, lecturer: 'dr Anna Nowak' }, KIND_LABELS)).toBe('dr Anna Nowak');
    expect(tabLabel({ ...EMPTY_FILTERS, group: 'GL2', kind: 'lab' }, KIND_LABELS)).toBe('GL2 · LAB');
    expect(tabLabel(EMPTY_FILTERS, KIND_LABELS)).toBe('Cały kierunek');
  });

  test('filters compare by value and know when one is active', () => {
    expect(sameFilters({ ...EMPTY_FILTERS, group: 'GL2' }, { ...EMPTY_FILTERS, group: 'GL2' })).toBe(true);
    expect(sameFilters(INITIAL_FILTERS, EMPTY_FILTERS)).toBe(false);
    expect(hasActiveFilter(INITIAL_FILTERS)).toBe(true);
    expect(hasActiveFilter(EMPTY_FILTERS)).toBe(false);
  });

  test('card lines show the day, room, group and lecturer', () => {
    expect(resultMeta(byId(plan(), 'mon-2'))).toBe('pn 10:15 · s. 2.14 · GL1 · L3');
    expect(tabCardMeta(otherLab)).toBe('s. 2.14 · GL2 · L5 · dr Anna Nowak');
  });
});

describe('classesForDay', () => {
  test('keeps one day in time order', () => {
    expect(classesForDay(plan(), 'tue-10').map((item) => item.id)).toEqual(['tue-1', 'tue-2', 'tue-3', 'field-gl2-l5-db']);
  });

  test('matches classes by weekday prefix when ScheduleDay uses short day ids', () => {
    const items = buildFieldPlan(SCHEDULE_DAYS, [otherLab, otherProject]);

    expect(classesForDay(items, 'tue').map((item) => item.id)).toEqual(['tue-1', 'tue-2', 'tue-3', 'field-gl2-l5-db']);
    expect(classesForDay(items, 'thu').map((item) => item.id)).toEqual(['thu-1', 'thu-2', 'field-gl3-p2-io']);
  });
});

describe('mergeAddedIntoDays', () => {
  test('puts an added class into its day in time order with its group', () => {
    const merged = mergeAddedIntoDays(SCHEDULE_DAYS, [otherLab]);
    const tuesday = merged.find((day) => day.id === 'tue-10')!;

    expect(tuesday.classes.map((item) => item.id)).toEqual(['tue-1', 'tue-2', 'tue-3', 'field-gl2-l5-db']);
    expect(tuesday.classes[3]).toMatchObject({ room: 's. 2.14', lecturer: 'dr Anna Nowak', groupLabel: 'GL2 · L5', kind: 'lab' });
  });

  test('skips student classes and leaves days without additions untouched', () => {
    const mine = byId(plan(), 'mon-2');
    const merged = mergeAddedIntoDays(SCHEDULE_DAYS, [mine]);

    expect(merged.find((day) => day.id === 'mon-9')!.classes).toHaveLength(4);
    expect(merged[0]).toBe(SCHEDULE_DAYS[0]);
  });
});
