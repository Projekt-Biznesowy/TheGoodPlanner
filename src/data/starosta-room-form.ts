import type { ClassKind } from '@/data/mock-schedule';
import type {
  CreateRoomProposalInput,
  RoomProposalCreateError,
  RoomProposalScope,
} from '@/services/room-proposals-types';

export interface StarostaClassOption {
  id: string;
  studentClassId: string | null;
  lecturerClassId: string | null;
  classOccurrenceId: string;
  classSeriesId: string;
  classTitle: string;
  classKind: ClassKind;
  groupCode: string;
  subgroupLabel: string;
  scheduleLabel: string;
  dateLabel: string;
  currentRoom: string;
  lecturerName: string;
  selectLabel: string;
}

export const ALL_GROUP_CLASS_OPTIONS: StarostaClassOption[] = [
  {
    id: 'st-gl1-db',
    studentClassId: 'mon-2',
    lecturerClassId: 'lect-gl1-l3',
    classOccurrenceId: 'occ-mon-2',
    classSeriesId: 'ser-gl1-db',
    classTitle: 'Bazy danych',
    classKind: 'lab',
    groupCode: 'GL1',
    subgroupLabel: 'L3',
    scheduleLabel: 'Pn 10:15–11:45',
    dateLabel: 'Poniedziałek 9.11 · 10:15–11:45',
    currentRoom: '2.14',
    lecturerName: 'dr Anna Nowak',
    selectLabel: 'Bazy danych LAB · pn 10:15 · s. 2.14',
  },
  {
    id: 'st-gl1-sk',
    studentClassId: 'mon-3',
    lecturerClassId: 'lect-gl1-sk',
    classOccurrenceId: 'occ-mon-3',
    classSeriesId: 'ser-gl1-sk',
    classTitle: 'Sieci komputerowe',
    classKind: 'exercise',
    groupCode: 'GL1',
    subgroupLabel: 'C2',
    scheduleLabel: 'Pn 12:15–13:45',
    dateLabel: 'Poniedziałek 9.11 · 12:15–13:45',
    currentRoom: '3.05',
    lecturerName: 'mgr Piotr Zieliński',
    selectLabel: 'Sieci komputerowe ĆW · pn 12:15 · s. 3.05',
  },
  {
    id: 'st-gl1-so',
    studentClassId: 'wed-2',
    lecturerClassId: 'lect-gl1-so',
    classOccurrenceId: 'occ-wed-2',
    classSeriesId: 'ser-gl1-so',
    classTitle: 'Systemy operacyjne',
    classKind: 'lab',
    groupCode: 'GL1',
    subgroupLabel: 'L3',
    scheduleLabel: 'Śr 10:45–12:15',
    dateLabel: 'Środa 11.11 · 10:45–12:15',
    currentRoom: '2.11',
    lecturerName: 'dr hab. Marek Wójcik',
    selectLabel: 'Systemy operacyjne LAB · śr 10:45 · s. 2.11',
  },
  {
    id: 'st-gl2-db',
    studentClassId: null,
    lecturerClassId: 'lect-gl2-db',
    classOccurrenceId: 'occ-gl2-db',
    classSeriesId: 'ser-gl2-db',
    classTitle: 'Bazy danych',
    classKind: 'lab',
    groupCode: 'GL2',
    subgroupLabel: 'L5',
    scheduleLabel: 'Wt 12:15–13:45',
    dateLabel: 'Wtorek 10.11 · 12:15–13:45',
    currentRoom: '2.14',
    lecturerName: 'dr Anna Nowak',
    selectLabel: 'Bazy danych LAB · wt 12:15 · s. 2.14',
  },
  {
    id: 'st-gl7-db',
    studentClassId: null,
    lecturerClassId: 'lect-gl7',
    classOccurrenceId: 'occ-mon-gl7',
    classSeriesId: 'ser-gl7-db',
    classTitle: 'Bazy danych',
    classKind: 'lab',
    groupCode: 'GL7',
    subgroupLabel: 'GL7',
    scheduleLabel: 'Pn 12:15–13:45',
    dateLabel: 'Poniedziałek 9.11 · 12:15–13:45',
    currentRoom: '2.14',
    lecturerName: 'dr Anna Nowak',
    selectLabel: 'Bazy danych LAB · pn 12:15 · s. 2.14',
  },
];

export const STAROSTA_ROOM_COPY = {
  offlineTitle: 'Jesteś offline',
  offlineMessage: 'Bez internetu nie wyślesz propozycji sali. Wpisane dane zostaną zachowane.',
  offlineButtonLabel: 'Wyślesz po połączeniu z internetem',
  errorTitle: 'Nie udało się wysłać propozycji',
  errorDescription: 'Serwer nie odpowiedział. Prowadzący nie dostał propozycji. Dane w formularzu zostały, spróbuj ponownie.',
  errorNotAllowedDescription: 'Tylko starosta może zgłaszać propozycje zmiany sali dla swojej grupy.',
  errorInvalidInputDescription: 'Sprawdź numer proponowanej sali i uzasadnienie.',
  retryLabel: 'Spróbuj ponownie',
  submitLabel: 'Wyślij propozycję do prowadzącego',
  sendingLabel: 'Wysyłanie…',
  sentTitle: 'Propozycja wysłana do prowadzącego',
  afterSendNote:
    'Do decyzji prowadzącego plan grupy się nie zmienia. Gdy prowadzący przyjmie propozycję, zmiana od razu trafi do planu.',
  backLabel: 'Wróć do panelu starosty',
} as const;

/** Filters selectable classes strictly to the starosta's own dean group. */
export function classesForStarostaGroup(
  deanGroup: string,
  allClasses: StarostaClassOption[] = ALL_GROUP_CLASS_OPTIONS,
): StarostaClassOption[] {
  const normalized = deanGroup.trim().toUpperCase();
  return allClasses.filter((cls) => cls.groupCode.toUpperCase() === normalized);
}

export interface StarostaRoomValidationErrors {
  proposedRoom?: string;
  reason?: string;
}

export function validateStarostaRoomForm({
  proposedRoom,
  reason,
  currentRoom,
}: {
  proposedRoom: string;
  reason: string;
  currentRoom: string;
}): StarostaRoomValidationErrors {
  const errors: StarostaRoomValidationErrors = {};
  const trimmedRoom = proposedRoom.trim();
  const trimmedReason = reason.trim();

  if (!trimmedRoom) {
    errors.proposedRoom = 'Wpisz proponowaną salę.';
  } else if (trimmedRoom.toLowerCase() === currentRoom.trim().toLowerCase()) {
    errors.proposedRoom = 'Proponowana sala musi różnić się od obecnej.';
  }

  if (!trimmedReason) {
    errors.reason = 'Napisz krótki powód zmiany sali.';
  }

  return errors;
}

export function buildCreateRoomProposalInput(
  cls: StarostaClassOption,
  form: {
    scope: RoomProposalScope;
    proposedRoom: string;
    reason: string;
    proposedRoomSeats?: number | null;
  },
): CreateRoomProposalInput {
  return {
    studentClassId: cls.studentClassId,
    lecturerClassId: cls.lecturerClassId,
    scope: form.scope,
    classOccurrenceId: form.scope === 'occurrence' ? cls.classOccurrenceId : null,
    classSeriesId: form.scope === 'series' ? cls.classSeriesId : null,
    classTitle: cls.classTitle,
    classKind: cls.classKind,
    scheduleLabel: cls.scheduleLabel,
    dateLabel: cls.dateLabel,
    groupCode: cls.groupCode,
    currentRoom: cls.currentRoom,
    proposedRoom: form.proposedRoom.trim(),
    proposedRoomSeats: form.proposedRoomSeats ?? null,
    reason: form.reason.trim(),
  };
}

export function starostaRoomErrorDescription(error?: RoomProposalCreateError | null): string {
  switch (error) {
    case 'not-allowed':
      return STAROSTA_ROOM_COPY.errorNotAllowedDescription;
    case 'invalid-input':
      return STAROSTA_ROOM_COPY.errorInvalidInputDescription;
    case 'unavailable':
    case null:
    case undefined:
      return STAROSTA_ROOM_COPY.errorDescription;
  }
}

export interface StarostaRoomFormStateInput {
  isOffline: boolean;
  saving: boolean;
  hasClasses: boolean;
  submitError?: RoomProposalCreateError | null;
}

export interface StarostaRoomFormViewState {
  banner: 'offline' | 'error' | 'none';
  buttonLabel: string;
  buttonDisabled: boolean;
  buttonLoading: boolean;
  canSubmit: boolean;
  errorRetrying: boolean;
}

export function resolveStarostaRoomFormState({
  isOffline,
  saving,
  hasClasses,
  submitError = null,
}: StarostaRoomFormStateInput): StarostaRoomFormViewState {
  if (isOffline) {
    return {
      banner: 'offline',
      buttonLabel: STAROSTA_ROOM_COPY.offlineButtonLabel,
      buttonDisabled: true,
      buttonLoading: false,
      canSubmit: false,
      errorRetrying: false,
    };
  }

  const banner = submitError ? 'error' : 'none';

  return {
    banner,
    buttonLabel: saving ? STAROSTA_ROOM_COPY.sendingLabel : STAROSTA_ROOM_COPY.submitLabel,
    buttonDisabled: !hasClasses,
    buttonLoading: saving,
    canSubmit: hasClasses && !saving,
    errorRetrying: banner === 'error' && saving,
  };
}
