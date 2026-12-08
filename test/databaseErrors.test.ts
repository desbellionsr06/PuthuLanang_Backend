import assert from 'node:assert/strict';
import test from 'node:test';
import { isTransientDbConnectionError } from '../src/config/db';

test('database: classifies transient connection codes', () => {
  assert.equal(isTransientDbConnectionError({ code: 'ECONNRESET' }), true);
  assert.equal(isTransientDbConnectionError({ code: 'ETIMEDOUT' }), true);
  assert.equal(isTransientDbConnectionError({ code: 'PROTOCOL_CONNECTION_LOST' }), true);
});

test('database: rejects non-recoverable SQL and validation errors', () => {
  assert.equal(isTransientDbConnectionError({ code: 'ER_DUP_ENTRY' }), false);
  assert.equal(isTransientDbConnectionError({ code: 'ER_ACCESS_DENIED_ERROR' }), false);
  assert.equal(isTransientDbConnectionError(new Error('syntax error near field')), false);
  assert.equal(isTransientDbConnectionError(null), false);
});

test('database: recognizes transient connection message variants', () => {
  assert.equal(isTransientDbConnectionError(new Error('Connection lost: The server closed the connection')), true);
  assert.equal(isTransientDbConnectionError({ message: 'eCONNRESET while reading socket' }), true);
});
