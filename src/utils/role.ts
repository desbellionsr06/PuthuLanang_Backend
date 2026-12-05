import { UserRole } from '../types';

/**
 * Menormalkan nama role dari tabel `roles` MySQL ke union type UserRole.
 */
export function normalizeUserRole(roleName?: string | null): UserRole {
  const normalized = String(roleName || 'customer').trim().toLowerCase();
  if (normalized === 'owner') return 'owner';
  if (normalized === 'cashier') return 'cashier';
  if (normalized === 'manager') return 'manager';
  return 'customer';
}

export function isAdminRole(role?: UserRole | string | null): boolean {
  const normalized = normalizeUserRole(role);
  return normalized === 'owner' || normalized === 'cashier' || normalized === 'manager';
}
