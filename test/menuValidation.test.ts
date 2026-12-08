import assert from 'node:assert/strict';
import test from 'node:test';
import { isSafeMenuImagePath } from '../src/services/menuService';

test('menu image: allows existing relative and upload paths', () => {
  assert.equal(isSafeMenuImagePath('/uploads/menu-123.jpg'), true);
  assert.equal(isSafeMenuImagePath('assets/images/puthu_bambu.png'), true);
  assert.equal(isSafeMenuImagePath('https://cdn.example.com/menu.jpg'), true);
});

test('menu image: rejects unsafe or unsupported paths', () => {
  assert.equal(isSafeMenuImagePath('../uploads/menu.jpg'), false);
  assert.equal(isSafeMenuImagePath('javascript:alert(1)'), false);
  assert.equal(isSafeMenuImagePath('/uploads/../secret.jpg'), false);
  assert.equal(isSafeMenuImagePath(''), false);
});
