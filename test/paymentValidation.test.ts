import assert from 'node:assert/strict';
import test from 'node:test';
import { createMidtransSnapCharge } from '../src/services/paymentService';

test('payment: rejects invalid server-side amounts without creating a transaction', async () => {
  await assert.rejects(() => createMidtransSnapCharge({ gross_amount: 0 }));
  await assert.rejects(() => createMidtransSnapCharge({ gross_amount: 1.5 }));
  await assert.rejects(() => createMidtransSnapCharge({ gross_amount: 100000001 }));
});

test('payment: rejects unsupported methods and malformed customer names', async () => {
  await assert.rejects(() => createMidtransSnapCharge({ gross_amount: 18000, payment_method: 'crypto' }));
  await assert.rejects(() => createMidtransSnapCharge({ gross_amount: 18000, customer_name: 'X' }));
});
