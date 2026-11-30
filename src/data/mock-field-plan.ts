import type { FieldClass } from '@/services/field-plan-types';

/**
 * Classes of other groups in the field (StudentFiltry.dc.html, items 2, 6 and 7).
 * Items 1, 3, 4 and 5 of the prototype belong to the student's own groups, so they come from their plan.
 */
export const OTHER_GROUP_CLASSES: FieldClass[] = [
  {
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
  },
  {
    id: 'field-gl2-c3-net',
    dayId: 'fri-13',
    startTime: '12:15',
    endTime: '13:45',
    kind: 'exercise',
    title: 'Sieci komputerowe',
    room: 's. 3.05',
    roomCode: '3.05',
    lecturer: 'mgr Piotr Zieliński',
    groupLabel: 'GL2 · C3',
    deanGroups: ['GL2'],
    mine: false,
  },
  {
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
    mine: false,
  },
];
