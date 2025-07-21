import { getSecureContext } from '../config/context';

/**
 * Kullanıcının bir permission string'ine (örn: "role/update") erişimi olup olmadığını kontrol eder.
 * - SUPER_ADMIN ise her zaman true döner.
 * - allowRoles'dan biri varsa true döner.
 * - permission varsa true döner.
 *
 * @param permission string (örn: "item/create", "role/update" ...)
 * @param allowRoles (opsiyonel) İzin için yeterli olacak roller. (örn: ["ADMIN"])
 * @returns boolean
 */
export function checkPermission(permission: string, allowRoles: string[] = []): boolean {
  const ctx = getSecureContext();

  if (!ctx) return false;

  if (ctx.roles.includes('SUPER_ADMIN')) {
    return true;
  }

  if (ctx.roles.some(r => allowRoles.includes(r))) {
    return true;
  }

  if (ctx.permissions.includes(permission)) {
    return true;
  }

  return false;
}
