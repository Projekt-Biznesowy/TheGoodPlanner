import { describe, expect, test } from '@jest/globals';

import {
  ALL_GROUP_CLASS_OPTIONS,
  buildCreateRoomProposalInput,
  classesForStarostaGroup,
  resolveStarostaRoomFormState,
  STAROSTA_ROOM_COPY,
  starostaRoomErrorDescription,
  validateStarostaRoomForm,
} from '@/data/starosta-room-form';

describe('classesForStarostaGroup', () => {
  test('offers only classes belonging to the starosta own group and excludes other groups', () => {
    const gl1 = classesForStarostaGroup('GL1', ALL_GROUP_CLASS_OPTIONS);
    expect(gl1.length).toBeGreaterThan(0);
    expect(gl1.every((cls) => cls.groupCode === 'GL1')).toBe(true);
    expect(gl1.some((cls) => cls.groupCode === 'GL2' || cls.groupCode === 'GL7')).toBe(false);

    const gl2 = classesForStarostaGroup('GL2', ALL_GROUP_CLASS_OPTIONS);
    expect(gl2.map((cls) => cls.groupCode)).toEqual(['GL2']);
  });
});

describe('validateStarostaRoomForm', () => {
  test('requires non-empty proposed room different from current room and non-empty reason', () => {
    expect(validateStarostaRoomForm({ proposedRoom: '', reason: '', currentRoom: '2.14' })).toEqual({
      proposedRoom: 'Wpisz proponowaną salę.',
      reason: 'Napisz krótki powód zmiany sali.',
    });

    expect(
      validateStarostaRoomForm({ proposedRoom: '2.14', reason: 'Brak rzutnika', currentRoom: '2.14' }),
    ).toEqual({
      proposedRoom: 'Proponowana sala musi różnić się od obecnej.',
    });

    expect(
      validateStarostaRoomForm({ proposedRoom: '3.12', reason: 'Wolna pracownia z 20 miejscami', currentRoom: '2.14' }),
    ).toEqual({});
  });
});

describe('buildCreateRoomProposalInput', () => {
  const gl1Class = classesForStarostaGroup('GL1')[0];

  test('sets classOccurrenceId for occurrence scope and classSeriesId for series scope', () => {
    const occ = buildCreateRoomProposalInput(gl1Class, {
      scope: 'occurrence',
      proposedRoom: ' 3.12 ',
      reason: ' Lepsza sala ',
    });
    expect(occ.scope).toBe('occurrence');
    expect(occ.classOccurrenceId).toBe(gl1Class.classOccurrenceId);
    expect(occ.classSeriesId).toBeNull();
    expect(occ.proposedRoom).toBe('3.12');
    expect(occ.reason).toBe('Lepsza sala');

    const series = buildCreateRoomProposalInput(gl1Class, {
      scope: 'series',
      proposedRoom: '3.12',
      reason: 'Stała zmiana',
    });
    expect(series.scope).toBe('series');
    expect(series.classOccurrenceId).toBeNull();
    expect(series.classSeriesId).toBe(gl1Class.classSeriesId);
  });
});

describe('resolveStarostaRoomFormState', () => {
  test('shows offline banner and disables submit when offline', () => {
    const state = resolveStarostaRoomFormState({
      isOffline: true,
      saving: false,
      hasClasses: true,
      submitError: 'unavailable',
    });
    expect(state.banner).toBe('offline');
    expect(state.buttonDisabled).toBe(true);
    expect(state.canSubmit).toBe(false);
    expect(state.buttonLabel).toBe(STAROSTA_ROOM_COPY.offlineButtonLabel);
  });

  test('shows error banner and keeps submit enabled for retry when online', () => {
    const idleError = resolveStarostaRoomFormState({
      isOffline: false,
      saving: false,
      hasClasses: true,
      submitError: 'unavailable',
    });
    expect(idleError.banner).toBe('error');
    expect(idleError.buttonDisabled).toBe(false);
    expect(idleError.canSubmit).toBe(true);
    expect(idleError.errorRetrying).toBe(false);
    expect(starostaRoomErrorDescription('unavailable')).toBe(STAROSTA_ROOM_COPY.errorDescription);

    const retrying = resolveStarostaRoomFormState({
      isOffline: false,
      saving: true,
      hasClasses: true,
      submitError: 'unavailable',
    });
    expect(retrying.errorRetrying).toBe(true);
    expect(retrying.buttonLoading).toBe(true);
    expect(retrying.buttonLabel).toBe(STAROSTA_ROOM_COPY.sendingLabel);
  });
});
