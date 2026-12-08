import assert from 'node:assert/strict';
import test from 'node:test';
import { parseOrderIdentifier } from '../src/controllers/orderController';

test('order identifier: accepts numeric and ORD-prefixed identifiers', () => {
  assert.equal(parseOrderIdentifier('123'), 123);
  assert.equal(parseOrderIdentifier('ORD-123'), 123);
  assert.equal(parseOrderIdentifier(123), 123);
});

test('order identifier: rejects malformed, negative, and unsafe values', () => {
  assert.equal(parseOrderIdentifier(''), null);
  assert.equal(parseOrderIdentifier('ORD-abc'), null);
  assert.equal(parseOrderIdentifier('-12'), null);
  assert.equal(parseOrderIdentifier('12abc'), null);
  assert.equal(parseOrderIdentifier(Number.MAX_SAFE_INTEGER + 1), null);
});
