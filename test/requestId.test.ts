import assert from 'node:assert/strict';
import test from 'node:test';
import { sanitizeRequestId } from '../src/config/logger';

test('request ID: preserves valid tracing IDs', () => {
  assert.equal(sanitizeRequestId('trace-1234'), 'trace-1234');
});

test('request ID: replaces unsafe and oversized values', () => {
  const generated = sanitizeRequestId('bad id with spaces');
  assert.notEqual(generated, 'bad id with spaces');
  assert.match(generated, /^[0-9a-f-]{36}$/i);
  assert.match(sanitizeRequestId('A'.repeat(129),), /^[0-9a-f-]{36}$/i);
});
