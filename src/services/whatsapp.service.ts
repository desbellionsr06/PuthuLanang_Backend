// src/services/whatsapp.service.ts
import axios from 'axios';
import { env } from '../config/env';
import { logger } from '../config/logger';
import { AppError } from '../errors/AppError';
import { toFonntePhone } from '../utils/phone';

export interface FonnteSendResponse {
  status: boolean;
  target?: string[];
  id?: string[];
  message?: string;
  reason?: string;
  process?: string;
}

function isTimeoutError(error: any): boolean {
  const code = String(error?.code || '').toUpperCase();
  const name = String(error?.name || '');
  const msg = String(error?.message || '').toLowerCase();
  return (
    code === 'ECONNABORTED' ||
    code === 'ETIMEDOUT' ||
    code === 'ERR_CANCELED' ||
    name === 'AbortError' ||
    name === 'CanceledError' ||
    msg.includes('timeout') ||
    msg.includes('aborted')
  );
}

/**
 * Mengirim pesan WhatsApp melalui gateway Fonnte API.
 * Digunakan untuk pengiriman kode verifikasi OTP, status pesanan, dan konfirmasi tiket.
 *
 * @param targetNumber Nomor WhatsApp tujuan (contoh: '08123456789' atau '628123456789')
 * @param message Teks pesan yang akan dikirim
 * @returns Data response dari API Fonnte
 */
export const sendWhatsAppMessage = async (
  targetNumber: string,
  message: string
): Promise<FonnteSendResponse> => {
  const token = (process.env.FONNTE_TOKEN || env.FONNTE_TOKEN || '').trim();

  // Normalisasi target ke format digit internasional `628...` agar diterima konsisten oleh Fonnte
  const cleanPhone = toFonntePhone(targetNumber);
  if (!cleanPhone || cleanPhone.length < 10) {
    throw new AppError('Nomor WhatsApp tujuan tidak valid.', 400, true, 'INVALID_PHONE');
  }

  // Jika token belum diset dan sedang di mode development, catat log aman tanpa crash
  if (!token || token === 'isi_token_fonnte_anda') {
    if (env.DEV_MODE) {
      logger.warn(
        { target: cleanPhone },
        '[FONNTE DEV] FONNTE_TOKEN belum diatur di .env. Pesan WhatsApp disimulasikan terkirim.'
      );
      return {
        status: true,
        message: 'Mode simulasi development aktif (token Fonnte belum diatur).',
      };
    }
    console.error('[whatsapp.service.sendWhatsAppMessage] FONNTE_TOKEN belum dikonfigurasi di environment server.', {
      target: cleanPhone,
      nodeEnv: env.NODE_ENV,
      devMode: env.DEV_MODE,
    });
    throw new AppError(
      'Layanan pengiriman OTP WhatsApp belum dikonfigurasi di server.',
      503,
      true,
      'OTP_SERVICE_UNCONFIGURED'
    );
  }

  const startedAt = Date.now();
  const timeoutMs = env.FONNTE_TIMEOUT_MS;
  const controller = new AbortController();
  const abortTimer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await axios.post<FonnteSendResponse>(
      'https://api.fonnte.com/send',
      {
        target: cleanPhone,
        message,
        countryCode: '62',
      },
      {
        headers: {
          Authorization: token,
          'Content-Type': 'application/json',
        },
        timeout: timeoutMs,
        signal: controller.signal,
      }
    );

    // Fonnte bisa mengembalikan HTTP 200 tetapi status: false di JSON body
    if (response.data && response.data.status === false) {
      const reason = response.data.reason || response.data.message || 'Ditolak oleh gateway Fonnte';
      console.error('[whatsapp.service.sendWhatsAppMessage] Fonnte menolak pengiriman:', {
        target: cleanPhone,
        httpStatus: response.status,
        durationMs: Date.now() - startedAt,
        reason,
        data: response.data,
      });
      logger.error({ target: cleanPhone, reason }, 'Gagal mengirim pesan via Fonnte.');
      throw new AppError(
        `Pengiriman kode OTP WhatsApp ditolak layanan gateway (${reason}).`,
        502,
        true,
        'OTP_GATEWAY_REJECTED'
      );
    }

    logger.info(
      { target: cleanPhone, durationMs: Date.now() - startedAt },
      'Pesan WhatsApp berhasil dikirim via Fonnte.'
    );
    return response.data;
  } catch (error: any) {
    if (error instanceof AppError) {
      throw error;
    }

    const durationMs = Date.now() - startedAt;
    const httpStatus = error?.response?.status as number | undefined;
    const axiosCode = error?.code as string | undefined;
    const timedOut = isTimeoutError(error);
    const errMsg =
      error?.response?.data?.reason ||
      error?.response?.data?.message ||
      error?.message ||
      'Gagal menghubungi server WhatsApp Fonnte';

    logger.error({ target: cleanPhone, httpStatus, axiosCode, durationMs, err: errMsg }, 'Error API Fonnte');
    console.error('[whatsapp.service.sendWhatsAppMessage] Error API Fonnte:', {
      target: cleanPhone,
      httpStatus,
      axiosCode,
      timedOut,
      durationMs,
      data: error?.response?.data,
      message: errMsg,
    });

    // Jika di dev mode, jangan blokir alur registrasi jika Fonnte bermasalah
    if (env.DEV_MODE) {
      logger.warn('Dev Mode: Melewati error Fonnte agar alur demo tetap dapat dilanjutkan.');
      return {
        status: false,
        message: `Dev Mode bypass: ${errMsg}`,
      };
    }

    if (timedOut) {
      throw new AppError(
        'Layanan pengiriman OTP WhatsApp sedang lambat (timeout). Silakan coba lagi beberapa saat.',
        503,
        true,
        'OTP_GATEWAY_TIMEOUT'
      );
    }

    throw new AppError(
      'Gagal mengirim kode OTP melalui layanan WhatsApp. Pastikan nomor aktif atau coba lagi beberapa saat.',
      502,
      true,
      'OTP_GATEWAY_ERROR'
    );
  } finally {
    clearTimeout(abortTimer);
  }
};
