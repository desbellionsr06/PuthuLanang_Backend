import { Response, NextFunction } from 'express';
import jwt, { SignOptions } from 'jsonwebtoken';
import { env } from '../config/env';
import { AuthenticatedRequest, JwtUserPayload, UserRole } from '../types';
import { findUserById, isAuthorizedAdmin } from '../models/userModel';
import { normalizeUserRole } from '../utils/role';

export function signJwtToken(payload: JwtUserPayload): string {
  const options: SignOptions = {
    expiresIn: env.JWT_EXPIRES as SignOptions['expiresIn'],
  };
  return jwt.sign(payload, env.JWT_SECRET, options);
}

export function verifyJwtToken(token: string): JwtUserPayload | null {
  try {
    const decoded = jwt.verify(token, env.JWT_SECRET);
    if (!decoded || typeof decoded !== 'object') return null;

    const payload = decoded as Partial<JwtUserPayload>;
    if (!Number.isInteger(payload.id) || Number(payload.id) <= 0) return null;
    if (typeof payload.no_whatsapp !== 'string' || payload.no_whatsapp.trim().length === 0) return null;
    if (typeof payload.nama !== 'string' || payload.nama.trim().length === 0) return null;
    if (!['owner', 'cashier', 'customer', 'manager'].includes(payload.role || '')) return null;

    return {
      id: Number(payload.id),
      no_whatsapp: payload.no_whatsapp.trim(),
      nama: payload.nama.trim(),
      role: payload.role as UserRole,
    };
  } catch {
    return null;
  }
}

function extractBearerToken(req: AuthenticatedRequest): string {
  const raw = req.headers.authorization || '';
  const match = raw.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : '';
}

/**
 * Middleware wajib JWT Token. Mengisi req.user jika valid.
 */
export const authenticateJwt = (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void => {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({
      status: 'error',
      message: 'Akses ditolak. Header Authorization: Bearer <jwt_token> wajib disertakan.',
    });
    return;
  }

  const payload = verifyJwtToken(token);
  if (!payload) {
    res.status(401).json({
      status: 'error',
      message: 'Token JWT tidak valid atau sudah kedaluwarsa.',
    });
    return;
  }

  req.user = payload;
  next();
};

/**
 * Middleware RBAC: membatasi endpoint untuk peran tertentu ('owner', 'cashier', 'customer', 'manager').
 * Mengembalikan error 403 Forbidden jika token bertipe 'customer' mengakses endpoint admin.
 */
export const authorizeRoles = (...allowedRoles: UserRole[]) => {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ status: 'error', message: 'Pengguna belum terautentikasi.' });
      return;
    }

    // Blokir akses customer ke endpoint admin
    if (req.user.role === 'customer' && !allowedRoles.includes('customer')) {
      res.status(403).json({
        status: 'error',
        message: 'Akses ditolak (403 Forbidden). Akun pelanggan (customer) dilarang mengakses endpoint manajerial/admin.',
      });
      return;
    }

    if (!allowedRoles.includes(req.user.role)) {
      res.status(403).json({
        status: 'error',
        message: `Akses ditolak (403 Forbidden). Fitur ini khusus peran: ${allowedRoles.join(', ')}.`,
      });
      return;
    }

    next();
  };
};

/**
 * Middleware kompatibilitas pelanggan (JWT atau token legacy `server-token-<no_wa>` + user_id)
 * agar Flutter app lama yang belum refresh token tetap berfungsi tanpa merusak logika bisnis.
 */
export const authenticateCustomerOrLegacy = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ error: 'Token autentikasi wajib disertakan.' });
    return;
  }

  const jwtPayload = verifyJwtToken(token);
  if (jwtPayload) {
    req.user = jwtPayload;
    next();
    return;
  }

  // Fallback token legacy `server-token-<no_whatsapp>`
  const rawUserId = req.body?.user_id ?? req.query?.user_id;
  const userId = Number(rawUserId);
  if (!Number.isInteger(userId) || userId <= 0) {
    res.status(401).json({ error: 'Token JWT tidak valid atau user_id tidak disertakan.' });
    return;
  }

  try {
    const user = await findUserById(userId);
    if (!user) {
      res.status(401).json({ error: 'Akun tidak ditemukan atau sudah dihapus.' });
      return;
    }
    if (token !== `server-token-${user.no_whatsapp}`) {
      res.status(403).json({ error: 'Sesi tidak valid untuk akun ini.' });
      return;
    }
    req.user = {
      id: Number(user.id),
      nama: String(user.nama),
      no_whatsapp: String(user.no_whatsapp),
      role: normalizeUserRole(user.role_name),
    };
    next();
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Gagal memverifikasi sesi.';
    res.status(500).json({ error: message });
  }
};

/**
 * Middleware khusus Admin/Manajer:
 * Memprioritaskan JWT dengan role 'manager', 'owner', atau 'cashier'.
 * Memvalidasi pembatasan akun admin maksimal 3 akun sah.
 * Jika masih membawa X-Admin-Key selama masa transisi, hanya diizinkan apabila valid.
 */
export const authenticateManager = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  const token = extractBearerToken(req);
  if (token) {
    const payload = verifyJwtToken(token);
    if (!payload) {
      res.status(401).json({ status: 'error', message: 'Token JWT staf/admin tidak valid atau kedaluwarsa.' });
      return;
    }
    if (payload.role === 'customer') {
      res.status(403).json({
        status: 'error',
        message: 'Akses ditolak (403 Forbidden). Akun customer dilarang mengakses panel admin.',
      });
      return;
    }
    if (!['owner', 'cashier', 'manager'].includes(payload.role)) {
      res.status(403).json({
        status: 'error',
        message: 'Akses ditolak (403 Forbidden). Memerlukan peran owner atau cashier.',
      });
      return;
    }

    // Validasi pembatasan: hanya akun admin sah (maksimal 3 akun pertama) yang berhak akses
    if (payload.id && payload.id > 0) {
      try {
        const authorized = await isAuthorizedAdmin(payload.id);
        if (!authorized) {
          res.status(403).json({
            status: 'error',
            message: 'Akses ditolak (403 Forbidden). Akun Anda tidak terdaftar dalam kuota admin sah yang berwenang (maksimal 3 akun).',
          });
          return;
        }
      } catch (err) {
        console.error('[authMiddleware.authenticateManager] Error memverifikasi kuota admin di database:', err);
        const message = err instanceof Error ? err.message : 'Gagal memverifikasi akses admin.';
        res.status(500).json({ status: 'error', message });
        return;
      }
    }

    req.user = payload;
    next();
    return;
  }

  const adminKey = req.headers['x-admin-key'] || req.query.admin_key;
  if (adminKey === env.ADMIN_SECRET) {
    req.user = {
      id: 0,
      no_whatsapp: 'admin-system',
      nama: 'Pemilik Gerai (Owner)',
      role: 'owner',
    };
    next();
    return;
  }

  res.status(403).json({ status: 'error', message: 'Akses admin tidak diizinkan.' });
};
