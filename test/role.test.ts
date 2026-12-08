import assert from 'node:assert/strict';
import test from 'node:test';
import { isAdminRole, normalizeUserRole } from '../src/utils/role';

test('role: normalizes supported roles', () => {
  assert.equal(normalizeUserRole('OWNER'), 'owner');
  assert.equal(normalizeUserRole(' cashier '), 'cashier');
  assert.equal(normalizeUserRole('manager'), 'manager');
  assert.equal(normalizeUserRole('customer'), 'customer');
});

test('role: unknown and missing roles fall back safely', () => {
  assert.equal(normalizeUserRole(undefined), 'customer');
  assert.equal(normalizeUserRole('superadmin'), 'customer');
  assert.equal(normalizeUserRole(''), 'customer');
});

test('role: authorization helper recognizes only staff roles', () => {
  assert.equal(isAdminRole('owner'), true);
  assert.equal(isAdminRole('cashier'), true);
  assert.equal(isAdminRole('manager'), true);
  assert.equal(isAdminRole('customer'), false);
  assert.equal(isAdminRole('unknown'), false);
});
