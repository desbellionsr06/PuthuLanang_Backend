import assert from 'node:assert/strict';
import test from 'node:test';
import { hashPassword, isHashedPassword, verifyPassword } from '../src/utils/password';

test('password: hashes verify correctly and use unique salts', () => {
  const first = hashPassword('Correct horse battery staple');
  const second = hashPassword('Correct horse battery staple');
  assert.equal(isHashedPassword(first), true);
  assert.notEqual(first, second);
  assert.equal(verifyPassword('Correct horse battery staple', first).valid, true);
  assert.equal(verifyPassword('wrong password', first).valid, false);
});

test('password: rejects malformed and blocked legacy hashes', () => {
  assert.equal(verifyPassword('secret', 'scrypt$broken').valid, false);
  assert.equal(verifyPassword('secret', 'scrypt$not-a-salt$zz').valid, false);
  assert.equal(verifyPassword('secret', '').valid, false);
  assert.equal(verifyPassword('secret', 'google-oauth-admin').valid, false);
});

test('password: preserves legacy plaintext compatibility', () => {
  assert.deepEqual(verifyPassword('legacy-secret', 'legacy-secret'), {
    valid: true,
    needsRehash: true,
  });
  assert.equal(verifyPassword('wrong-secret', 'legacy-secret').valid, false);
});
