import assert from 'node:assert/strict';
import test from 'node:test';
import { getPhoneVariants, isValidPhoneNumber, normalizePhoneNumber, toFonntePhone } from '../src/utils/phone';

test('phone: normalizes Indonesian formats and whitespace', () => {
  assert.equal(normalizePhoneNumber(' 0812-3098-6076 '), '081230986076');
  assert.equal(normalizePhoneNumber('+62 812 3098 6076'), '081230986076');
  assert.equal(normalizePhoneNumber('6281230986076'), '081230986076');
  assert.equal(normalizePhoneNumber('81230986076'), '081230986076');
});

test('phone: supports Fonnte format and equivalent variants', () => {
  assert.equal(toFonntePhone('081230986076'), '6281230986076');
  assert.equal(toFonntePhone('+62 812 3098 6076'), '6281230986076');
  const variants = getPhoneVariants('81230986076');
  assert.equal(variants.includes('081230986076'), true);
  assert.equal(variants.includes('6281230986076'), true);
  assert.equal(variants.includes('+6281230986076'), true);
});

test('phone: preserves email identifiers and rejects invalid inputs', () => {
  assert.equal(normalizePhoneNumber('  ADMIN@Example.COM '), 'admin@example.com');
  assert.equal(isValidPhoneNumber('admin@example.com'), false);
  assert.equal(isValidPhoneNumber(''), false);
  assert.equal(isValidPhoneNumber('123'), false);
  assert.equal(isValidPhoneNumber('+1 202 555 0123'), false);
});
