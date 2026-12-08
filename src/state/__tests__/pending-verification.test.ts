import { beforeEach, describe, expect, test } from '@jest/globals';

import {
  clearAllPendingVerifications,
  clearPendingVerification,
  createPendingVerificationStore,
  getPendingVerification,
  setPendingVerification,
} from '@/state/pending-verification';

describe('createPendingVerificationStore', () => {
  test('stores and retrieves password, name, and field keyed by normalized email', () => {
    const store = createPendingVerificationStore();
    store.set('  Jan.K@Student.PK.edu.pl ', {
      password: 'haslo-testowe-10',
      name: '  Jan Kowalski  ',
      field: 'Informatyka, I st., rok 1',
    });

    expect(store.get('jan.k@student.pk.edu.pl')).toEqual({
      password: 'haslo-testowe-10',
      name: 'Jan Kowalski',
      field: 'Informatyka, I st., rok 1',
    });
    expect(store.get('JAN.K@STUDENT.PK.EDU.PL')).toEqual({
      password: 'haslo-testowe-10',
      name: 'Jan Kowalski',
      field: 'Informatyka, I st., rok 1',
    });
  });

  test('ignores blank email or empty password without throwing', () => {
    const store = createPendingVerificationStore();
    store.set('   ', { password: 'haslo-testowe-10', name: 'Jan' });
    store.set('jan@student.pk.edu.pl', { password: '', name: 'Jan' });

    expect(store.get('')).toBeNull();
    expect(store.get('   ')).toBeNull();
    expect(store.get('jan@student.pk.edu.pl')).toBeNull();
  });

  test('preserves password whitespace and returns a defensive copy on get', () => {
    const store = createPendingVerificationStore();
    store.set('jan@student.pk.edu.pl', { password: '  haslo ze spacjami  ', name: 'Jan' });

    const fetched = store.get('jan@student.pk.edu.pl');
    expect(fetched).toEqual({ password: '  haslo ze spacjami  ', name: 'Jan' });

    if (fetched) {
      fetched.password = 'zmienione';
      fetched.name = 'Zmienione';
    }

    expect(store.get('jan@student.pk.edu.pl')).toEqual({
      password: '  haslo ze spacjami  ',
      name: 'Jan',
    });
  });

  test('preserves earlier name and field when unverified sign-in updates only the password', () => {
    const store = createPendingVerificationStore();
    store.set('jan@student.pk.edu.pl', {
      password: 'pierwsze-haslo-10',
      name: 'Jan Kowalski',
      field: 'Informatyka, I st., rok 2',
    });
    store.set('JAN@STUDENT.PK.EDU.PL', {
      password: 'drugie-haslo-10',
    });

    expect(store.get('jan@student.pk.edu.pl')).toEqual({
      password: 'drugie-haslo-10',
      name: 'Jan Kowalski',
      field: 'Informatyka, I st., rok 2',
    });
  });

  test('allows clearing name and setting field to null explicitly on a new sign-up', () => {
    const store = createPendingVerificationStore();
    store.set('anna@pk.edu.pl', {
      password: 'haslo-testowe-10',
      name: 'Anna Nowak',
      field: 'Informatyka, I st., rok 1',
    });
    store.set('anna@pk.edu.pl', {
      password: 'nowe-haslo-10',
      name: '   ',
      field: null,
    });

    expect(store.get('anna@pk.edu.pl')).toEqual({
      password: 'nowe-haslo-10',
      field: null,
    });
  });

  test('clear removes only the targeted email and clearAll empties the store', () => {
    const store = createPendingVerificationStore();
    store.set('pierwszy@student.pk.edu.pl', { password: 'haslo-pierwsze-10' });
    store.set('drugi@student.pk.edu.pl', { password: 'haslo-drugie-10' });

    store.clear(' PIERWSZY@STUDENT.PK.EDU.PL ');
    expect(store.get('pierwszy@student.pk.edu.pl')).toBeNull();
    expect(store.get('drugi@student.pk.edu.pl')).toEqual({ password: 'haslo-drugie-10' });

    store.clear('');
    store.clearAll();
    expect(store.get('drugi@student.pk.edu.pl')).toBeNull();
  });
});

describe('default pending verification helpers', () => {
  beforeEach(() => {
    clearAllPendingVerifications();
  });

  test('shares module-level state across set, get, and clear helpers', () => {
    setPendingVerification('kasia@student.pk.edu.pl', {
      password: 'sekretne-haslo-10',
      name: 'Kasia',
      field: null,
    });
    expect(getPendingVerification('Kasia@student.pk.edu.pl')).toEqual({
      password: 'sekretne-haslo-10',
      name: 'Kasia',
      field: null,
    });

    clearPendingVerification('kasia@student.pk.edu.pl');
    expect(getPendingVerification('kasia@student.pk.edu.pl')).toBeNull();
  });
});
