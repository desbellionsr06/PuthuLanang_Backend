import { Router } from 'express';
import { z } from 'zod';
import { authenticateJwt } from '../middlewares/authMiddleware';
import { validateBody } from '../middlewares/validateMiddleware';
import * as authController from '../controllers/authController';

const router = Router();

function extractPhoneBody(raw: unknown): unknown {
  if (!raw || typeof raw !== 'object') return raw;
  const obj = raw as Record<string, unknown>;
  const noWhatsapp = obj.no_whatsapp ?? obj.phone ?? obj.no_wa ?? obj.whatsapp;
  return {
    ...obj,
    no_whatsapp:
      typeof noWhatsapp === 'string' || typeof noWhatsapp === 'number'
        ? String(noWhatsapp).trim()
        : noWhatsapp,
  };
}

const LoginSchema = z.preprocess(
  extractPhoneBody,
  z.object({
    no_whatsapp: z.string().trim().min(3, 'Nomor WhatsApp wajib diisi.').max(100),
    password: z.string().min(1, 'Password wajib diisi.').max(128),
  })
);

const RegisterSchema = z.preprocess(
  extractPhoneBody,
  z.object({
    nama: z.string().trim().min(2, 'Nama minimal 2 karakter.').max(100),
    no_whatsapp: z.string().trim().min(6, 'Nomor WhatsApp minimal 6 karakter.').max(30),
    password: z.string().min(6, 'Password minimal 6 karakter.').max(128),
  })
);

const SendOtpSchema = z.preprocess(
  extractPhoneBody,
  z.object({
    no_whatsapp: z.string().trim().min(6, 'Nomor WhatsApp wajib diisi.').max(30),
    type: z.enum(['register', 'forgot', 'login']).optional(),
  })
);

const VerifyOtpSchema = z.preprocess(
  extractPhoneBody,
  z.object({
    no_whatsapp: z.string().trim().min(6, 'Nomor WhatsApp wajib diisi.').max(30),
    otp_code: z.string().trim().min(4, 'Kode OTP wajib diisi.').max(10),
    nama: z.string().trim().max(100).optional(),
    password: z.string().max(128).optional(),
    is_register: z.boolean().optional(),
  })
);

const ForgotPasswordSchema = z.preprocess(
  extractPhoneBody,
  z.object({
    no_whatsapp: z.string().trim().min(6, 'Nomor WhatsApp wajib diisi.').max(30),
    otp_code: z.string().trim().min(4, 'Kode OTP wajib diisi.').max(10),
    new_password: z.string().min(6, 'Password baru minimal 6 karakter.').max(128),
  })
);

const UpdateProfileSchema = z.object({
  nama: z.string().trim().min(2, 'Nama lengkap minimal 2 karakter.').max(100),
});

const ChangePasswordSchema = z.object({
  current_password: z.string().min(1, 'Password saat ini wajib diisi.').max(128),
  new_password: z.string().min(6, 'Password baru minimal 6 karakter.').max(128),
});

const ManagerTokenSchema = z.object({
  email: z.string().email('Email manajer tidak valid.'),
  nama: z.string().trim().min(1).max(100).default('Manajer Puthu Lanang'),
  role: z.enum(['owner', 'cashier', 'manager']).default('owner'),
});

const FcmTokenSchema = z.object({
  fcm_token: z.string().min(10, 'FCM token tidak valid.').max(255),
});

// Autentikasi & Sesi
router.post('/user-login', validateBody(LoginSchema), authController.login);
router.post('/verify-session', authController.verifySession);
router.post('/user-register', validateBody(RegisterSchema), authController.register);
router.post('/send-otp', validateBody(SendOtpSchema), authController.sendOtp);
router.post('/verify-otp', validateBody(VerifyOtpSchema), authController.verifyOtp);
router.post('/forgot-password', validateBody(ForgotPasswordSchema), authController.forgotPassword);
router.post('/manager-token', validateBody(ManagerTokenSchema), authController.issueManagerToken);

// Manajemen Profil User & Perangkat (Wajib JWT)
router.get('/me', authenticateJwt, authController.getProfile);
router.patch('/profile', authenticateJwt, validateBody(UpdateProfileSchema), authController.updateProfile);
router.patch(
  '/change-password',
  authenticateJwt,
  validateBody(ChangePasswordSchema),
  authController.changePassword
);
router.patch('/fcm-token', authenticateJwt, validateBody(FcmTokenSchema), authController.updateFcmToken);

export default router;
