import assert from 'node:assert/strict';
import test from 'node:test';
import { isTransientDbConnectionError } from '../src/config/db';

test('health: degraded database classification remains explicit', () => {
  assert.equal(isTransientDbConnectionError({ code: 'ECONNREFUSED' }), true);
  assert.equal(isTransientDbConnectionError({ code: 'ER_ACCESS_DENIED_ERROR' }), false);
});
