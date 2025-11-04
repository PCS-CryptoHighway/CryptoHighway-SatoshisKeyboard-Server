import { getSecureContext, SecurityContext, setSecureContext } from '../config/context';
import { HttpError } from '../types/error';

type PermissionOptions = {
  ownerId?: string;
  /** Son segmentteki OWN işaretinin prefix'i. Varsayılan: "OWN_" */
  ownerPrefix?: string;
  allowRoles?: string[];
};

/** "user/OWN_UPDATE" gibi son segmentten OWN_* algılar. */
function isOwnPermission(permission: string, ownerPrefix = 'OWN_'): boolean {
  const actionSegment = permission.split('/').pop() ?? '';
  return actionSegment.toUpperCase().startsWith(ownerPrefix.toUpperCase());
}

/**
 * Örnek izinler:
 * - "user/UPDATE"
 * - "user/OWN_UPDATE"  -> sahiplik gerektirir (ctx.userId === ownerId) + izin match
 * - "trade/OWN_CANCEL" -> sahiplik gerektirir
 */
export function checkPermission(
  permission: string,
  { ownerId, ownerPrefix = 'OWN_', allowRoles = [] }: PermissionOptions = {},
): boolean {
  const ctx = getSecureContext();
  if (!ctx) return false;

  // 1) Süper admin
  if (ctx.roles.includes('SUPER_ADMIN')) return true;

  const own = isOwnPermission(permission, ownerPrefix);

  if (own) {
    // OWN izinleri için önce sahiplik zorunlu
    if (!ownerId) return false;
    if (String(ctx.userId) !== String(ownerId)) return false;

    // Sahiplik sağlandı — ya role ya explicit OWN izni yeterli
    const hasRole = ctx.roles.some(r => allowRoles.includes(r));
    const hasExplicit = ctx.permissions.includes(permission);
    return hasRole || hasExplicit;
  }

  // OWN olmayan izinler: role veya explicit permission yeterli
  if (ctx.roles.some(r => allowRoles.includes(r))) return true;
  return ctx.permissions.includes(permission);
}

/**
 * checkPermission başarısızsa HttpError fırlatır.
 * - Context yoksa 401 Unauthorized
 * - Yetki yoksa 403 Forbidden
 */
export function ensurePermission(permission: string, opts: PermissionOptions = {}): void {
  const ctx = getSecureContext();
  if (!ctx) {
    throw new HttpError(401, 'Unauthorized', {
      permission,
      reason: 'NO_CONTEXT',
    });
  }

  // Önce dene: geçtiyse erken çık (gereksiz hesap yok)
  if (checkPermission(permission, opts)) return;

  const { ownerId, ownerPrefix = 'OWN_', allowRoles = [] } = opts;

  // Buradan sonrası sadece başarısızlıkta çalışır
  const own = isOwnPermission(permission, ownerPrefix);

  const details: Record<string, unknown> = {
    permission,
    isOwn: own,
    ctxUserId: ctx.userId ?? null,
    ownerId: ownerId ?? null,
    roles: ctx.roles,
    // Güvenlik için tüm permission listesini eklemiyoruz.
  };

  // Hata nedenini daha anlamlı yazalım
  if (own) {
    if (!ownerId) {
      details.reason = 'OWN_PERMISSION_REQUIRES_OWNER_ID';
    } else if (String(ctx.userId) !== String(ownerId)) {
      details.reason = 'OWNER_MISMATCH';
    } else {
      // Sahiplik sağlanmış, o halde explicit OWN_* izni eksik
      details.reason = 'MISSING_OWN_PERMISSION';
    }
  } else {
    // Ne rol ne de düz permission yeterli
    details.reason = 'MISSING_PERMISSION_OR_ROLE';
    details.allowRolesTried = allowRoles;
  }

  throw new HttpError(403, 'Forbidden', details);
}

export async function runAs<T>(fn: () => Promise<T>, role: string = 'SUPER_ADMIN'): Promise<T> {
  const current = getSecureContext();
  if (!current) {
    throw new HttpError(401, 'Unauthorized', { reason: 'NO_CONTEXT' });
  }

  // Rolü bir kere ekle (duplicate olmasın)
  const elevatedRoles = current.roles.includes(role) ? current.roles : [...current.roles, role];

  const elevatedCtx: SecurityContext = {
    ...current,
    roles: elevatedRoles,
  };

  // setSecureContext(ALS.run) yeni bir asenkron kapsam açar.
  // try/finally'e gerek yok; kapsam bittiğinde otomatik eski bağlama döner.
  return setSecureContext(elevatedCtx, async () => {
    return await fn();
  });
}

/**
 * Mevcut güvenlik bağlamındaki (context) kullanıcının belirli bir role (veya SUPER_ADMIN)
 * sahip olup olmadığını kontrol eder.
 * @param roleName Kontrol edilecek rol (örn: "ADMIN")
 * @returns {boolean} Role sahipse true, değilse false.
 */
export function hasRole(roleName: string): boolean {
  const ctx = getSecureContext();
  if (!ctx) return false;
  if (ctx.roles.includes('SUPER_ADMIN')) return true;
  return ctx.roles.includes(roleName);
}
