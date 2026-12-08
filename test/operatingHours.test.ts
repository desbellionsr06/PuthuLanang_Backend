import assert from 'node:assert/strict';
import test from 'node:test';
import { isWithinOperatingHoursAt } from '../src/services/orderService';

test('operating hours: supports opening and closing boundaries', () => {
  assert.equal(isWithinOperatingHoursAt(new Date('2026-12-08T10:30:00Z'), false), true); // 17:30 WIB
  assert.equal(isWithinOperatingHoursAt(new Date('2026-12-08T14:30:00Z'), false), true); // 21:30 WIB
  assert.equal(isWithinOperatingHoursAt(new Date('2026-12-08T10:29:00Z'), false), false);
  assert.equal(isWithinOperatingHoursAt(new Date('2026-12-08T14:31:00Z'), false), false);
});

test('operating hours: configured bypass preserves demo behavior', () => {
  assert.equal(isWithinOperatingHoursAt(new Date('2026-12-08T00:00:00Z'), true), true);
});
