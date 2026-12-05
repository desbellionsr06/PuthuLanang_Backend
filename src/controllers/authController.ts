import { Request, Response } from 'express';
import { env } from '../config/env';
import { AppError } from '../errors/AppError';
import { verifyJwtToken } from '../middlewares/authMiddleware';
import * as authService from '../services/authService';
import { AuthenticatedRequest } from '../types';

function resolveErrorStatus(err: unknown, fallbackStatus = 400): number {
  if (err instanceof AppError) {
    return err.statusCode;
  }
  return fallbackStatus;
}

export async function login(req: Request, res: Response): Promise<void> {
  try {
    const data = await authService.loginCustomer(req.body.no_whatsapp, req.body.password);
    res.json({ message: 'Login berhasil', data });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Login gagal.';
    res.status(resolveErrorStatus(err, 400)).json({ message });
  }
}

export async function verifySession(req: Request, res: Response): Promise<void> {
  const bearer = (req.headers.authorization || '').replace(/^Bearer\s+/i, '').trim();
  if (!bearer) {
    res.status(401).json({ valid: false, message: 'Token tidak disertakan.' });
    return;
  }

  const payload = verifyJwtToken(bearer);
  if (!payload) {
    res.status(401).json({ valid: false, message: 'Token tidak valid atau sudah kedaluwarsa.' });
    return;
  }

  try {
    const user = await authService.verifyActiveSession(payload.id);
    if (!user) {
      res.status(401).json({ valid: false, message: 'Akun tidak ditemukan atau sudah dihapus.' });
      return;
    }
    res.json({ valid: true, user });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Gagal memverifikasi sesi.';
    res.status(500).json({ valid: false, message });
  }
}

export async function getProfile(req: AuthenticatedRequest, res: Response): Promise<void> {
  try {
    const data = await authService.getCurrentUserProfile(req.user!.id);
    res.json({ status: 'success', data });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Gagal mengambil profil pengguna.';
    res.status(resolveErrorStatus(err, 500)).json({ status: 'error', message });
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
    const message = err instanceof Error ? err.message : 'Gagal memperbarui profil pengguna.';
    res.status(resolveErrorStatus(err, 400)).json({ status: 'error', message });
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
    const message = err instanceof Error ? err.message : 'Gagal mengubah password.';
    res.status(resolveErrorStatus(err, 400)).json({ status: 'error', message });
  }
}

export async function register(req: Request, res: Response): Promise<void> {
  try {
    const data = await authService.registerCustomer(
      req.body.nama,
      req.body.no_whatsapp,
      req.body.password
    );
    res.status(201).json({ message: 'Registrasi berhasil!', data });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Registrasi gagal.';
    res.status(resolveErrorStatus(err, 400)).json({ message });
  }
}

export async function sendOtp(req: Request, res: Response): Promise<void> {
  try {
    const result = await authService.sendOtpCode(String(req.body.no_whatsapp), req.body.type);
    res.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Gagal mengirim OTP.';
    const status = message.includes('WhatsApp') && !env.DEV_MODE ? 502 : resolveErrorStatus(err, 400);
    res.status(status).json({ success: false, message });
  }
}

export async function verifyOtp(req: Request, res: Response): Promise<void> {
  try {
    const result = await authService.verifyOtpCode({
      nama: req.body.nama,
      no_whatsapp: String(req.body.no_whatsapp),
      password: req.body.password,
      otp_code: String(req.body.otp_code),
      is_register: Boolean(req.body.is_register),
    });
    res.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Verifikasi OTP gagal.';
    res.status(resolveErrorStatus(err, 400)).json({ message });
  }
}

export async function forgotPassword(req: Request, res: Response): Promise<void> {
  try {
    await authService.resetPasswordWithOtp(
      String(req.body.no_whatsapp),
      String(req.body.otp_code),
      String(req.body.new_password)
    );
    res.json({ message: 'Password berhasil diubah. Silakan masuk dengan password baru.' });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Gagal mengubah password.';
    res.status(resolveErrorStatus(err, 400)).json({ message });
  }
}

export async function issueManagerToken(req: Request, res: Response): Promise<void> {
  const adminKey = req.headers['x-admin-key'];
  if (adminKey !== env.ADMIN_SECRET) {
    res.status(403).json({ message: 'Kunci admin tidak valid.' });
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
    const message = err instanceof Error ? err.message : 'Gagal menerbitkan token manajer.';
    const statusCode =
      err?.statusCode || (message.includes('403') || message.includes('maksimal 3') ? 403 : 500);
    res.status(statusCode).json({ message });
  }
}

export async function updateFcmToken(req: AuthenticatedRequest, res: Response): Promise<void> {
  try {
    await authService.updateUserFcmToken(req.user!.id, req.body.fcm_token);
    res.json({ status: 'success', message: 'FCM token perangkat berhasil disinkronkan.' });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Gagal menyimpan FCM token.';
    res.status(500).json({ status: 'error', message });
  }
}
