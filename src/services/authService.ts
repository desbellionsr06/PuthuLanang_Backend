import { env } from '../config/env';
import { logger } from '../config/logger';
import { AppError } from '../errors/AppError';
import { signJwtToken } from '../middlewares/authMiddleware';
import * as userModel from '../models/userModel';
import { JwtUserPayload, UserRole } from '../types';
import { hashPassword, verifyPassword } from '../utils/password';
import { isValidPhoneNumber, normalizePhoneNumber } from '../utils/phone';
import { normalizeUserRole } from '../utils/role';
import { sendWhatsAppMessage } from './whatsapp.service';

export async function loginCustomer(noWhatsapp: string, password: string) {
  const normalizedPhone = normalizePhoneNumber(noWhatsapp);
  if (!normalizedPhone) {
    throw new AppError('Nomor WhatsApp wajib diisi.', 400);
  }

  const user = await userModel.findUserByPhone(normalizedPhone);

  const check = user ? verifyPassword(password, user.password) : { valid: false, needsRehash: false };
  if (!user || !check.valid) {
    throw new AppError('Nomor WhatsApp atau password salah.', 401);
  }

  // Migrasi transparan akun legacy plaintext ke hash scrypt saat berhasil login
  if (check.needsRehash) {
    try {
      await userModel.updateUserPasswordById(Number(user.id), hashPassword(password));
    } catch (err) {
      logger.warn({ err, userId: user.id }, 'Gagal auto-upgrade hash password legacy');
    }
  }

  const role = normalizeUserRole(user.role_name);
  const payload: JwtUserPayload = {
    id: Number(user.id),
    no_whatsapp: String(user.no_whatsapp),
    nama: String(user.nama),
    role,
  };

  return {
    id: payload.id,
    nama: payload.nama,
    no_whatsapp: payload.no_whatsapp,
    role: payload.role,
    token: `server-token-${payload.no_whatsapp}`,
    jwt_token: signJwtToken(payload),
  };
}

export async function verifyActiveSession(userId: number) {
  const user = await userModel.findUserById(userId);
  if (!user) {
    return null;
  }

  return {
    id: Number(user.id),
    nama: String(user.nama),
    no_whatsapp: String(user.no_whatsapp),
    role: normalizeUserRole(user.role_name),
    is_verified: Boolean(user.is_verified ?? 1),
    created_at: user.created_at ?? null,
  };
}

export async function getCurrentUserProfile(userId: number) {
  const user = await userModel.findUserById(userId);
  if (!user) {
    throw new AppError('Akun pengguna tidak ditemukan.', 404);
  }

  return {
    id: Number(user.id),
    nama: String(user.nama),
    no_whatsapp: String(user.no_whatsapp),
    role: normalizeUserRole(user.role_name),
    is_verified: Boolean(user.is_verified ?? 1),
    has_fcm_token: Boolean(user.fcm_token),
    created_at: user.created_at ?? null,
  };
}

export async function updateCurrentUserProfile(userId: number, nama: string) {
  const cleanName = nama.trim();
  if (cleanName.length < 2) {
    throw new AppError('Nama minimal 2 karakter.', 400);
  }

  const updated = await userModel.updateUserProfile(userId, cleanName);
  if (!updated) {
    throw new AppError('Akun pengguna tidak ditemukan.', 404);
  }

  const freshUser = await userModel.findUserById(userId);
  if (!freshUser) {
    throw new AppError('Akun pengguna tidak ditemukan.', 404);
  }

  const role = normalizeUserRole(freshUser.role_name);
  const payload: JwtUserPayload = {
    id: Number(freshUser.id),
    no_whatsapp: String(freshUser.no_whatsapp),
    nama: String(freshUser.nama),
    role,
  };

  return {
    user: {
      id: payload.id,
      nama: payload.nama,
      no_whatsapp: payload.no_whatsapp,
      role: payload.role,
      is_verified: Boolean(freshUser.is_verified ?? 1),
      created_at: freshUser.created_at ?? null,
    },
    jwt_token: signJwtToken(payload),
  };
}

export async function changeCurrentUserPassword(
  userId: number,
  currentPassword: string,
  newPassword: string
): Promise<void> {
  if (newPassword.length < 6) {
    throw new AppError('Password baru minimal 6 karakter.', 400);
  }
  if (currentPassword === newPassword) {
    throw new AppError('Password baru tidak boleh sama dengan password saat ini.', 400);
  }

  const user = await userModel.findUserById(userId);
  if (!user) {
    throw new AppError('Akun pengguna tidak ditemukan.', 404);
  }

  const check = verifyPassword(currentPassword, user.password);
  if (!check.valid) {
    throw new AppError('Password saat ini tidak sesuai.', 400);
  }

  const hashed = hashPassword(newPassword);
  await userModel.updateUserPasswordById(userId, hashed);
}

export async function registerCustomer(nama: string, noWhatsapp: string, password: string) {
  const cleanName = nama.trim();
  const normalizedPhone = normalizePhoneNumber(noWhatsapp);

  if (!isValidPhoneNumber(normalizedPhone)) {
    throw new AppError(
      'Format nomor WhatsApp tidak valid. Gunakan format 08... atau 628... (9-15 digit).',
      400
    );
  }

  if (password.length < 6) {
    throw new AppError('Password minimal 6 karakter.', 400);
  }

  const existing = await userModel.findUserByPhone(normalizedPhone);
  if (existing) {
    throw new AppError('Nomor WhatsApp sudah terdaftar. Silakan masuk.', 409);
  }

  const hashedPassword = hashPassword(password);
  const newUserId = await userModel.createUser({
    role_id: 1,
    nama: cleanName,
    no_whatsapp: normalizedPhone,
    password: hashedPassword,
    is_verified: 1,
  });

  const payload: JwtUserPayload = {
    id: newUserId,
    nama: cleanName,
    no_whatsapp: normalizedPhone,
    role: 'customer',
  };

  return {
    id: payload.id,
    nama: cleanName,
    no_whatsapp: normalizedPhone,
    role: 'customer' as UserRole,
    token: `server-token-${normalizedPhone}`,
    jwt_token: signJwtToken(payload),
  };
}

export async function sendOtpCode(noWhatsapp: string, type?: string) {
  const normalizedPhone = normalizePhoneNumber(noWhatsapp);
  if (!isValidPhoneNumber(normalizedPhone)) {
    throw new AppError(
      'Format nomor WhatsApp tidak valid. Gunakan format 08... atau 628... (9-15 digit).',
      400
    );
  }

  const existing = await userModel.findUserByPhone(normalizedPhone);
  const isExist = !!existing;

  if (type === 'register' && isExist) {
    throw new AppError('Nomor WhatsApp sudah terdaftar. Silakan masuk.', 409);
  }
  if (type === 'forgot' && !isExist) {
    throw new AppError('Akun belum terdaftar. Silakan daftar terlebih dahulu.', 404);
  }

  const otpCode = Math.floor(1000 + Math.random() * 9000).toString();
  const expiresAt = new Date(Date.now() + 5 * 60 * 1000);

  await userModel.createOtpCode(normalizedPhone, otpCode, expiresAt);

  const templatePesan =
    `🔒 *KODE OTP PUTHU LANANG MALANG*\n\n` +
    `Halo! Kode verifikasi Anda adalah: *${otpCode}*\n\n` +
    `⏱️ Kode ini berlaku selama *5 menit*.\n` +
    `⚠️ JANGAN bagikan kode ini kepada siapa pun demi keamanan akun Anda.\n\n` +
    `_Puthu Lanang Malang — Cita Rasa Pusaka Sejak 1935_`;

  try {
    await sendWhatsAppMessage(normalizedPhone, templatePesan);
    return {
      success: true,
      message: 'Kode OTP berhasil dikirim ke nomor WhatsApp Anda.',
    };
  } catch (error) {
    const statusCode = error instanceof AppError ? error.statusCode : 502;
    const errorCode = error instanceof AppError ? error.code : 'OTP_GATEWAY_ERROR';
    const errorMessage = error instanceof Error ? error.message : String(error);

    logger.error(
      { err: errorMessage, statusCode, errorCode, noWhatsapp: normalizedPhone, type },
      'Gagal mengirim OTP WhatsApp via Fonnte'
    );
    console.error('[authService.sendOtpCode] Gagal mengirim OTP via Fonnte:', {
      noWhatsapp: normalizedPhone,
      type,
      statusCode,
      errorCode,
      error: errorMessage,
    });

    if (env.DEV_MODE) {
      return {
        success: true,
        message: 'Kode OTP sedang diproses (Dev Mode aktif).',
      };
    }

    // Hapus OTP yang gagal terkirim agar tidak meninggalkan kode OTP menggantung di DB
    try {
      await userModel.deleteOtpByPhone(normalizedPhone);
    } catch (cleanupErr) {
      console.error('[authService.sendOtpCode] Gagal membersihkan OTP setelah error Fonnte:', cleanupErr);
    }

    if (error instanceof AppError) {
      throw error;
    }

    throw new AppError(
      'Gagal mengirim pesan OTP ke nomor WhatsApp. Pastikan nomor aktif atau coba lagi beberapa saat.',
      502,
      true,
      'OTP_GATEWAY_ERROR'
    );
  }
}

export async function verifyOtpCode(params: {
  no_whatsapp: string;
  otp_code: string;
  nama?: string;
  password?: string;
  is_register?: boolean;
}) {
  const normalizedPhone = normalizePhoneNumber(params.no_whatsapp);
  const validOtp = await userModel.findValidOtp(normalizedPhone, params.otp_code.trim());
  if (!validOtp) {
    throw new AppError('Kode OTP salah atau sudah kedaluwarsa.', 400);
  }

  if (!params.is_register) {
    return { message: 'OTP valid. Silakan reset password Anda.' };
  }

  const cleanName = (params.nama || '').trim();
  if (cleanName.length < 2) {
    throw new AppError('Nama lengkap minimal 2 karakter wajib diisi untuk registrasi.', 400);
  }
  if (!params.password || params.password.length < 6) {
    throw new AppError('Password minimal 6 karakter wajib diisi untuk registrasi.', 400);
  }

  const registered = await registerCustomer(cleanName, normalizedPhone, params.password);
  await userModel.deleteOtpByPhone(normalizedPhone);

  return {
    message: 'Registrasi & Verifikasi Berhasil!',
    data: registered,
  };
}

export async function resetPasswordWithOtp(
  noWhatsapp: string,
  otpCode: string,
  newPassword: string
) {
  const normalizedPhone = normalizePhoneNumber(noWhatsapp);
  if (newPassword.length < 6) {
    throw new AppError('Password baru minimal 6 karakter.', 400);
  }

  const validOtp = await userModel.findValidOtp(normalizedPhone, otpCode.trim());
  if (!validOtp) {
    throw new AppError('Kode OTP salah atau sudah kedaluwarsa.', 400);
  }

  const hashedPassword = hashPassword(newPassword);
  const updated = await userModel.updateUserPassword(normalizedPhone, hashedPassword);
  if (!updated) {
    throw new AppError('Akun tidak ditemukan.', 404);
  }

  await userModel.deleteOtpByPhone(normalizedPhone);
}

/**
 * Menerbitkan JWT Token resmi untuk peran Pemantau/Manajer (Next.js Web Admin)
 * berdasarkan email Google OAuth yang sudah terverifikasi di server Next.js.
 * Membatasi maksimal 3 akun admin sah.
 */
export async function issueManagerJwtToken(
  email: string,
  nama: string,
  role: 'owner' | 'cashier' | 'manager' = 'owner'
) {
  const cleanEmail = email.trim().toLowerCase();
  const roleId = role === 'cashier' ? 3 : 2;

  // upsertManagerUser akan membatasi maksimal 3 admin
  const managerId = await userModel.upsertManagerUser(cleanEmail, nama, roleId);

  const payload: JwtUserPayload = {
    id: managerId,
    no_whatsapp: cleanEmail,
    nama,
    role,
  };

  return {
    jwt_token: signJwtToken(payload),
    user: payload,
  };
}

export async function updateUserFcmToken(userId: number, fcmToken: string): Promise<void> {
  await userModel.updateUserFcmToken(userId, fcmToken);
}

export async function listUsersForAdmin(roleFilter?: string) {
  const rows = await userModel.getAllUsersWithOrderSummary(roleFilter);
  return rows.map((row) => ({
    id: Number(row.id),
    nama: String(row.nama),
    no_whatsapp: String(row.no_whatsapp),
    role: normalizeUserRole(row.role_name),
    is_verified: Boolean(row.is_verified ?? 1),
    total_orders: Number(row.total_orders ?? 0),
    total_spent: Number(row.total_spent ?? 0),
    last_order_at: row.last_order_at ?? null,
    created_at: row.created_at ?? null,
  }));
}
