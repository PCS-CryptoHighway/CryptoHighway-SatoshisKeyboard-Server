import { getSecureContext } from '../config/context';
import { HttpError } from '../types/error';
import logger from '../config/logger';

/**
 * 🔴 K-14b · AYRICALIKLI GEÇİŞ İZ BIRAKIR (2026-08-29)
 *
 * ═══ KUSUR ═══════════════════════════════════════════════════════════════
 * `SUPER_ADMIN` iki yerde kısa devre yapıyor (`checkPermission` · `hasRole`)
 * ve ikisi de izin adına, sahipliğe (`ownerId`), `allowRoles`'a **bakmadan**
 * `true` dönüyor. Bu dosyada **`logger` hiç yoktu** (ölçüldü: 0 isabet) ⇒
 * *"hangi izinle geçti"* sorusunun cevabı **yoktu**. `RolePermission` tablosu
 * bu rol için hiç okunmuyor; `permission.seed.json` **3 satır** taşıyor —
 * ince taneli model fiilen kullanılmıyor çünkü hiç gerekmemiş.
 *
 * ═══ NEDEN ŞİMDİ, ROL VERİLMEDEN ÖNCE ════════════════════════════════════
 * Prod ölçümü: `SUPER_ADMIN` taşıyan kullanıcı **0** ⇒ bugün **inert**. Ama
 * K-14'ün Reader'da bekleyen yarısı (rol atama) tam olarak bunu değiştirecek.
 * **İz, ilk ayrıcalıklı hesaptan ÖNCE var olmalı** — sonradan eklenen bir
 * denetim, aradaki eylemleri kapsamaz.
 *
 * ⚠ BYPASS KALDIRILMADI, YALNIZ İZ EKLENDİ. Kaldırmak 41 yalnız-admin
 * kapısını ve 19 `hasRole` çağrısını bir anda kırar; o bir yetki modeli
 * yeniden tasarımıdır. Kapatılan şey **denetlenemezlik**, ayrıcalık değil.
 * Davranış bit-birebir aynıdır.
 */
const superAdminIzi = (yol: 'checkPermission' | 'hasRole', alanlar: Record<string, unknown>) => {
  logger.warn('security.superadmin.bypass', { yol, ...alanlar });
};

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

  // 1) Süper admin — geçer, AMA İZ BIRAKIR (K-14b).
  if (ctx.roles.includes('SUPER_ADMIN')) {
    superAdminIzi('checkPermission', {
      permission,
      userId: ctx.userId,
      ownerId: ownerId ?? null,
      allowRoles,
    });
    return true;
  }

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

// FIX (audit MEDIUM): kullanılmayan 'runAs' (mevcut bağlamı SUPER_ADMIN'e yükselten
// asenkron-kapsam helper'ı) kaldırıldı — hiçbir yerden çağrılmıyordu, gereksiz yetki-
// yükseltme saldırı yüzeyiydi. Gerektiğinde setSecureContext doğrudan kullanılır.

/**
 * Mevcut güvenlik bağlamındaki (context) kullanıcının belirli bir role (veya SUPER_ADMIN)
 * sahip olup olmadığını kontrol eder.
 * @param roleName Kontrol edilecek rol (örn: "ADMIN")
 * @returns {boolean} Role sahipse true, değilse false.
 */
export function hasRole(roleName: string): boolean {
  const ctx = getSecureContext();
  if (!ctx) return false;
  // İKİZ ÇIKIŞ: `checkPermission`dan AYRI bir yol. Biri izlenip diğeri
  // unutulursa ayrıcalıklı erişimin yarısı görünmez kalırdı
  // ([[feedback_ikiz_ekran]]).
  if (ctx.roles.includes('SUPER_ADMIN')) {
    superAdminIzi('hasRole', { roleName, userId: ctx.userId });
    return true;
  }
  return ctx.roles.includes(roleName);
}
