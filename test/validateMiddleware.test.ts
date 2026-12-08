import assert from 'node:assert/strict';
import test from 'node:test';
import { z } from 'zod';
import { validateBody } from '../src/middlewares/validateMiddleware';

function mockResponse() {
  const response: any = { statusCode: 200, body: undefined };
  response.status = (code: number) => { response.statusCode = code; return response; };
  response.json = (body: unknown) => { response.body = body; return response; };
  return response;
}

test('request validation: accepts valid object bodies', () => {
  const req: any = { body: { name: 'Puthu Bambu', qty: '2' } };
  const res = mockResponse();
  let nextCalled = false;
  validateBody(z.object({ name: z.string(), qty: z.coerce.number().int() }))(req, res, () => { nextCalled = true; });
  assert.equal(nextCalled, true);
  assert.deepEqual(req.body, { name: 'Puthu Bambu', qty: 2 });
});

test('request validation: rejects malformed and invalid bodies consistently', () => {
  const schema = z.object({ name: z.string() });
  for (const body of [null, [], 'text']) {
    const req: any = { body };
    const res = mockResponse();
    validateBody(schema)(req, res, () => assert.fail('next should not run'));
    assert.equal(res.statusCode, 400);
    assert.equal(res.body.code, 'VALIDATION_ERROR');
  }
});
