import assert from 'node:assert/strict';
import { test } from 'node:test';
import { effectiveRole } from '../src/accounts/effective-role.ts';

test('without assignments the base role is the effective role', () => {
  assert.equal(effectiveRole('student', []), 'student');
  assert.equal(effectiveRole('lecturer', []), 'lecturer');
});

test('a starosta assignment raises a student to starosta', () => {
  assert.equal(effectiveRole('student', ['starosta']), 'starosta');
});

test('an admin assignment raises any base role to admin', () => {
  assert.equal(effectiveRole('student', ['admin']), 'admin');
  assert.equal(effectiveRole('lecturer', ['admin']), 'admin');
});

test('admin wins over starosta regardless of order', () => {
  assert.equal(effectiveRole('student', ['starosta', 'admin']), 'admin');
  assert.equal(effectiveRole('student', ['admin', 'starosta']), 'admin');
});

test('a lecturer with an active starosta assignment is starosta', () => {
  assert.equal(effectiveRole('lecturer', ['starosta']), 'starosta');
});

test('unknown assignment roles do not change the base role', () => {
  assert.equal(effectiveRole('lecturer', ['superuser']), 'lecturer');
});
