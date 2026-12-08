import assert from 'node:assert/strict';
import test from 'node:test';
import { AppError } from '../src/errors/AppError';
import { errorHandler, notFoundHandler } from '../src/middlewares/errorMiddleware';

function mockResponse() {
  const response: any = { statusCode: 200, body: undefined };
  response.status = (code: number) => { response.statusCode = code; return response; };
  response.json = (body: unknown) => { response.body = body; return response; };
  return response;
}

test('error middleware: returns not-found response', () => {
  const req: any = { method: 'GET', originalUrl: '/missing' };
  const res = mockResponse();
  notFoundHandler(req, res);
  assert.equal(res.statusCode, 404);
  assert.equal(res.body.status, 'error');
});

test('error middleware: handles known and unexpected errors safely', () => {
  const req: any = { headers: {}, originalUrl: '/api/test', method: 'GET' }; 
  const knownRes = mockResponse();
  errorHandler(new AppError('Ditemukan masalah', 409), req, knownRes, () => {});
  assert.equal(knownRes.statusCode, 409);

  const unknownRes = mockResponse();
  errorHandler(new Error('database credentials=secret'), req, unknownRes, () => {});
  assert.equal(unknownRes.statusCode, 500);
  assert.equal(typeof unknownRes.body.message, 'string');
});
