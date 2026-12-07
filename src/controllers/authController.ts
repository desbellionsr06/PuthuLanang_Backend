import { Request, Response } from 'express';
import { isTransientDbConnectionError } from '../config/db';
import { dbEnvMeta, env } from '../config/env';
import { AppError } from '../errors/AppError';
import { verifyJwtToken } from '../middlewares/authMiddleware';
import * as authService from '../services/authService';
import { AuthenticatedRequest } from '../types';

function respondAuthError(res: Response, context: string, err: unknown, fallbackMessage: string): void {
  if (err instanceof AppError) {
    if (err.statusCode >= 500) {
      console.error(`[${context}] Operational upstream/service error:`, {
        statusCode: err.statusCode,
        code: err.code,
        message: err.message,
      });
    }
    res.status(err.statusCode).json({
      status: 'error',
      success: false,
      ...(err.code ? { code: err.code } : {}),
      message: err.message,
    });
    return;
  }

  const dbErr = err as { code?: string; errno?: number; sqlState?: string };
  const rawMessage = err instanceof Error ? err.message : fallbackMessage;
  console.error(`[${context}] Unexpected/Database error:`, {
    code: dbErr?.code,
    errno: dbErr?.errno,
    sqlState: dbErr?.sqlState,
    dbHostType: dbEnvMeta.hostType,
    dbPort: env.DB_PORT,
    dbSsl: env.DB_SSL,
    message: rawMessage,
    stack: err instanceof Error ? err.stack : undefined,
  });

  if (isTransientDbConnectionError(err)) {
    res.status(503).json({
      status: 'error',
      success: false,
      code: 'DB_UNAVAILABLE',
      message: 'Koneksi ke database sedang terganggu. Silakan coba lagi beberapa saat.',
    });
    return;
  }

  res.status(500).json({
    status: 'error',
    success: false,
    code: 'INTERNAL_SERVER_ERROR',
    message: env.NODE_ENV === 'production' ? fallbackMessage : rawMessage,
  });
}

export async function login(req: Request, res: Response): Promise<void> {
  try {
    const rawPhone = req.body.no_whatsapp ?? req.body.phone ?? req.body.no_wa;
    const data = await authService.loginCustomer(String(rawPhone || ''), String(req.body.password || ''));
    res.json({ status: 'success', success: true, message: 'Login berhasil', data });
  } catch (err) {
    respondAuthError(res, 'authController.login', err, 'Terjadi kesalahan server saat login.');
  }
}

export async function verifySession(req: Request, res: Response): Promise<void> {
  const bearer = (req.headers.authorization || '').replace(/^Bearer\s+/i, '').trim();
  if (!bearer) {
    res.status(401).json({ valid: false, status: 'error', message: 'Token tidak disertakan.' });
    return;
  }

  const payload = verifyJwtToken(bearer);
  if (!payload) {
    res.status(401).json({ valid: false, status: 'error', message: 'Token tidak valid atau sudah kedaluwarsa.' });
    return;
  }

  try {
    const user = await authService.verifyActiveSession(payload.id);
    if (!user) {
      res.status(401).json({ valid: false, status: 'error', message: 'Akun tidak ditemukan atau sudah dihapus.' });
      return;
    }
    res.json({ valid: true, user });
  } catch (err) {
    console.error('[authController.verifySession] Error:', err);
    const message = err instanceof Error ? err.message : 'Gagal memverifikasi sesi.';
    res.status(500).json({ valid: false, status: 'error', message });
  }
}

export async function getProfile(req: AuthenticatedRequest, res: Response): Promise<void> {
  try {
    const data = await authService.getCurrentUserProfile(req.user!.id);
    res.json({ status: 'success', data });
  } catch (err) {
    respondAuthError(res, 'authController.getProfile', err, 'Gagal mengambil profil pengguna.');
  }
}

export async function updateProfile(req: AuthenticatedRequest, res: Response): Promise<void> {
  try {
    const result = await authService.updateCurrentUserProfile(req.user!.id, req.body.nama);
    res.json({
      status: 'success',
      message: 'Profil pengguna berhasil diperbarui.',
      data: result.user,
      jwt_token: result.jwt_token,
    });
  } catch (err) {
    respondAuthError(res, 'authController.updateProfile', err, 'Gagal memperbarui profil pengguna.');
  }
}

export async function changePassword(req: AuthenticatedRequest, res: Response): Promise<void> {
  try {
    await authService.changeCurrentUserPassword(
      req.user!.id,
      req.body.current_password,
      req.body.new_password
    );
    res.json({
      status: 'success',
      message: 'Password berhasil diperbarui.',
    });
  } catch (err) {
    respondAuthError(res, 'authController.changePassword', err, 'Gagal mengubah password.');
  }
}

export async function register(req: Request, res: Response): Promise<void> {
  try {
    const rawPhone = req.body.no_whatsapp ?? req.body.phone ?? req.body.no_wa;
    const data = await authService.registerCustomer(
      String(req.body.nama || ''),
      String(rawPhone || ''),
      String(req.body.password || '')
    );
    res.status(201).json({ status: 'success', success: true, message: 'Registrasi berhasil!', data });
  } catch (err) {
    respondAuthError(res, 'authController.register', err, 'Terjadi kesalahan server saat registrasi.');
  }
}

export async function sendOtp(req: Request, res: Response): Promise<void> {
  const rawPhone = req.body.no_whatsapp ?? req.body.phone ?? req.body.no_wa;
  const type = typeof req.body.type === 'string' ? req.body.type.trim().toLowerCase() : undefined;

  if (!rawPhone || !String(rawPhone).trim()) {
    res.status(400).json({
      status: 'error',
      success: false,
      code: 'VALIDATION_ERROR',
      message: 'Nomor WhatsApp wajib diisi.',
    });
    return;
  }

  try {
    const result = await authService.sendOtpCode(String(rawPhone), type);
    res.json({ status: 'success', ...result });
  } catch (err) {
    respondAuthError(res, 'authController.sendOtp', err, 'Terjadi kesalahan server saat mengirim OTP.');
  }
}

export async function verifyOtp(req: Request, res: Response): Promise<void> {
  const rawPhone = req.body.no_whatsapp ?? req.body.phone ?? req.body.no_wa;
  const { nama, password, otp_code, is_register } = req.body;
  if (!rawPhone || !otp_code) {
    res.status(400).json({
      status: 'error',
      success: false,
      message: 'Nomor WhatsApp dan kode OTP wajib diisi.',
    });
    return;
  }

  try {
    const result = await authService.verifyOtpCode({
      nama,
      no_whatsapp: String(rawPhone),
      password,
      otp_code: String(otp_code),
      is_register: Boolean(is_register),
    });
    res.json({ status: 'success', success: true, ...result });
  } catch (err) {
    respondAuthError(res, 'authController.verifyOtp', err, 'Terjadi kesalahan server saat verifikasi OTP.');
  }
}

export async function forgotPassword(req: Request, res: Response): Promise<void> {
  const rawPhone = req.body.no_whatsapp ?? req.body.phone ?? req.body.no_wa;
  const { otp_code, new_password } = req.body;
  if (!rawPhone || !otp_code || !new_password) {
    res.status(400).json({
      status: 'error',
      success: false,
      message: 'Nomor WhatsApp, kode OTP, dan kata sandi baru wajib diisi.',
    });
    return;
  }

  try {
    await authService.resetPasswordWithOtp(
      String(rawPhone),
      String(otp_code),
      String(new_password)
    );
    res.json({
      status: 'success',
      success: true,
      message: 'Password berhasil diubah. Silakan masuk dengan password baru.',
    });
  } catch (err) {
    respondAuthError(res, 'authController.forgotPassword', err, 'Terjadi kesalahan server saat mengubah password.');
  }
}

export async function issueManagerToken(req: Request, res: Response): Promise<void> {
  const adminKey = req.headers['x-admin-key'];
  if (adminKey !== env.ADMIN_SECRET) {
    res.status(403).json({ status: 'error', message: 'Kunci admin tidak valid.' });
    return;
  }

  try {
    const result = await authService.issueManagerJwtToken(
      req.body.email,
      req.body.nama,
      req.body.role
    );
    res.json(result);
  } catch (err: any) {
    console.error('[authController.issueManagerToken] Error:', err);
    const message = err instanceof Error ? err.message : 'Gagal menerbitkan token manajer.';
    const statusCode =
      err?.statusCode || (message.includes('403') || message.includes('maksimal 3') ? 403 : 500);
    res.status(statusCode).json({ status: 'error', message });
  }
}

export async function updateFcmToken(req: AuthenticatedRequest, res: Response): Promise<void> {
  try {
    await authService.updateUserFcmToken(req.user!.id, req.body.fcm_token);
    res.json({ status: 'success', message: 'FCM token perangkat berhasil disinkronkan.' });
  } catch (err) {
    console.error('[authController.updateFcmToken] Error:', err);
    const message = err instanceof Error ? err.message : 'Gagal menyimpan FCM token.';
    res.status(500).json({ status: 'error', message });
  }
}
