import assert from 'node:assert/strict';
import test from 'node:test';
import { authenticateJwt, authorizeRoles, signJwtToken } from '../src/middlewares/authMiddleware';

function mockResponse() {
  const response: any = { statusCode: 200, body: undefined };
  response.status = (code: number) => { response.statusCode = code; return response; };
  response.json = (body: unknown) => { response.body = body; return response; };
  return response;
}

test('authorization middleware: rejects missing and invalid JWT', () => {
  const missingReq: any = { headers: {} };
  const missingRes = mockResponse();
  authenticateJwt(missingReq, missingRes, () => assert.fail('next should not run'));
  assert.equal(missingRes.statusCode, 401);

  const invalidReq: any = { headers: { authorization: 'Bearer invalid.token.value' } };
  const invalidRes = mockResponse();
  authenticateJwt(invalidReq, invalidRes, () => assert.fail('next should not run'));
  assert.equal(invalidRes.statusCode, 401);
});

test('authorization middleware: accepts valid JWT and enforces roles', () => {
  const token = signJwtToken({ id: 1, no_whatsapp: '081230986076', nama: 'User', role: 'customer' });
  const req: any = { headers: { authorization: `Bearer ${token}` } };
  const res = mockResponse();
  let nextCalled = false;
  authenticateJwt(req, res, () => { nextCalled = true; });
  assert.equal(nextCalled, true);

  const roleRes = mockResponse();
  authorizeRoles('owner', 'manager')(req, roleRes, () => assert.fail('customer should be forbidden'));
  assert.equal(roleRes.statusCode, 403);
});
