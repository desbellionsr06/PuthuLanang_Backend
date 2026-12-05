import crypto from 'crypto';

const SCRYPT_PREFIX = 'scrypt$';
const KEY_LENGTH = 64;
const BLOCKED_LEGACY_PASSWORDS = new Set(['', 'google-oauth-admin']);

/**
 * Menghasilkan hash password menggunakan Node.js crypto.scryptSync + salt acak 16 byte.
 * Format simpan: scrypt$<saltHex>$<hashHex>
 */
export function hashPassword(plainPassword: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derivedKey = crypto.scryptSync(plainPassword, salt, KEY_LENGTH).toString('hex');
  return `${SCRYPT_PREFIX}${salt}$${derivedKey}`;
}

export function isHashedPassword(storedPassword: string): boolean {
  return storedPassword.startsWith(SCRYPT_PREFIX);
}

/**
 * Memverifikasi password terhadap nilai yang tersimpan di MySQL.
 * Mendukung auto-migrasi akun lama (plaintext) tanpa memutus akun rekan tim,
 * sekaligus menolak login password untuk akun khusus OAuth ('google-oauth-admin').
 */
export function verifyPassword(
  plainPassword: string,
  storedPassword?: string | null
): { valid: boolean; needsRehash: boolean } {
  if (!storedPassword || BLOCKED_LEGACY_PASSWORDS.has(storedPassword)) {
    return { valid: false, needsRehash: false };
  }

  if (isHashedPassword(storedPassword)) {
    const parts = storedPassword.split('$');
    if (parts.length !== 3) {
      return { valid: false, needsRehash: false };
    }
    const [, salt, storedHashHex] = parts;
    const derivedBuf = crypto.scryptSync(plainPassword, salt, KEY_LENGTH);
    const storedBuf = Buffer.from(storedHashHex, 'hex');
    if (derivedBuf.length !== storedBuf.length) {
      return { valid: false, needsRehash: false };
    }
    const valid = crypto.timingSafeEqual(derivedBuf, storedBuf);
    return { valid, needsRehash: false };
  }

  // Fallback legacy plaintext (untuk kompatibilitas akun lama sebelum hashing)
  const plainBuf = Buffer.from(plainPassword, 'utf8');
  const storedBuf = Buffer.from(storedPassword, 'utf8');
  if (plainBuf.length !== storedBuf.length) {
    return { valid: false, needsRehash: false };
  }
  const valid = crypto.timingSafeEqual(plainBuf, storedBuf);
  return { valid, needsRehash: valid };
}
