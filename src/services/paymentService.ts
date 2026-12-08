import { createMidtransTransaction } from './midtransService';

/**
 * Kompatibilitas dengan rute /api/payment/create-charge
 */
export async function createMidtransSnapCharge(input: {
  gross_amount?: number;
  customer_name?: string;
  customer_phone?: string;
  payment_method?: string;
}): Promise<{ redirect_url: string; token: string }> {
  if (input.gross_amount != null && (!Number.isInteger(input.gross_amount) || input.gross_amount <= 0 || input.gross_amount > 100000000)) {
    throw new Error('gross_amount harus berupa bilangan bulat positif maksimal 100000000.');
  }
  const amount = input.gross_amount ?? 18000;
  if (input.customer_name !== undefined && (input.customer_name.trim().length < 2 || input.customer_name.length > 100)) {
    throw new Error('customer_name harus berisi 2 sampai 100 karakter.');
  }
  if (input.payment_method !== undefined && !['cash', 'qris', 'transfer'].includes(input.payment_method)) {
    throw new Error('payment_method tidak didukung.');
  }
  const orderId = `PL-TRX-${Date.now()}`;

  return createMidtransTransaction({
    orderId,
    grossAmount: amount,
    customerName: input.customer_name,
    customerPhone: input.customer_phone,
    paymentMethod: input.payment_method,
  });
}
