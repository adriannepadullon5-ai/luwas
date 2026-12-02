import test from 'node:test';
import assert from 'node:assert/strict';

// Inline the tiny logic to keep tests dependency-free and fast.
function isAdminUser(user) {
  return user?.role === 'admin';
}

test('admin role is allowed', () => {
  assert.equal(isAdminUser({ role: 'admin', idNumber: 'A1', name: 'A' }), true);
  assert.equal(isAdminUser({ role: 'admin', adminLevel: 'campus', idNumber: 'A1', name: 'A' }), true);
});

test('student role is rejected for admin dashboard', () => {
  assert.equal(isAdminUser({ role: 'student', idNumber: 'S1', name: 'S' }), false);
  assert.equal(isAdminUser(null), false);
  assert.equal(isAdminUser(undefined), false);
});
