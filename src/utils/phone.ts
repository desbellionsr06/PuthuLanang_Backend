/**
 * Utilitas normalisasi nomor WhatsApp/telepon Indonesia.
 * Mendukung format lokal (`08...`), internasional (`628...`, `+628...`), maupun tanpa awalan (`8...`),
 * sambil tetap menjaga email/identifier non-telepon (misal akun admin Google OAuth) tidak rusak.
 */

export function isEmailIdentifier(raw: string): boolean {
  return raw.includes('@');
}

/**
 * Mengubah nomor WhatsApp ke format kanonik lokal `08...` (selaras dengan Flutter mobile).
 * Contoh:
 * - "0812-3098-6076" -> "081230986076"
 * - "+62 812 3098 6076" -> "081230986076"
 * - "6281230986076" -> "081230986076"
 * - "81230986076" -> "081230986076"
 */
export function normalizePhoneNumber(raw: string): string {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return '';
  if (isEmailIdentifier(trimmed)) {
    return trimmed.toLowerCase();
  }

  const digits = trimmed.replace(/\D/g, '');
  if (!digits) return trimmed;

  if (digits.startsWith('62') && digits.length >= 10) {
    return `0${digits.slice(2)}`;
  }
  if (digits.startsWith('8') && digits.length >= 9 && digits.length <= 14) {
    return `0${digits}`;
  }
  return digits;
}

/**
 * Mengubah nomor WhatsApp ke format internasional tanpa `+` (`628...`) untuk gateway Fonnte.
 */
export function toFonntePhone(raw: string): string {
  const normalized = normalizePhoneNumber(raw);
  const digits = normalized.replace(/\D/g, '');
  if (!digits) return '';

  if (digits.startsWith('0')) {
    return `62${digits.slice(1)}`;
  }
  if (digits.startsWith('62')) {
    return digits;
  }
  if (digits.startsWith('8')) {
    return `62${digits}`;
  }
  return digits;
}

/**
 * Menghasilkan semua variasi format nomor WhatsApp yang ekuivalen (`08...`, `628...`, `+628...`)
 * untuk pencarian di database agar tetap cocok baik untuk data lama maupun data baru.
 */
export function getPhoneVariants(raw: string): string[] {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return [];

  if (isEmailIdentifier(trimmed)) {
    return [trimmed.toLowerCase()];
  }

  const variants = new Set<string>();
  const normalized = normalizePhoneNumber(trimmed);
  const fonnte = toFonntePhone(trimmed);

  if (normalized) variants.add(normalized);
  if (fonnte) {
    variants.add(fonnte);
    variants.add(`+${fonnte}`);
  }
  if (trimmed) variants.add(trimmed);

  return Array.from(variants);
}

/**
 * Validasi dasar format nomor telepon/WhatsApp (9–15 digit angka setelah normalisasi).
 */
export function isValidPhoneNumber(raw: string): boolean {
  if (!raw || typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed || isEmailIdentifier(trimmed)) return false;

  const normalized = normalizePhoneNumber(trimmed);
  return /^08\d{8,13}$/.test(normalized);
}

