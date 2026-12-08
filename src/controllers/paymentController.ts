import { Request, Response } from 'express';
import { createMidtransSnapCharge } from '../services/paymentService';

export async function createCharge(req: Request, res: Response): Promise<void> {
  try {
    if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
      res.status(400).json({ message: 'Payload pembayaran harus berupa object JSON.' });
      return;
    }
    const { redirect_url, token } = await createMidtransSnapCharge(req.body);
    res.json({
      message: 'Midtrans Snap Token Created',
      redirect_url,
      token,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Gagal membuat transaksi Snap.';
    res.status(400).json({ message });
  }
}

