"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.checkPermission = checkPermission;
exports.ensurePermission = ensurePermission;
exports.runAs = runAs;
exports.hasRole = hasRole;
const context_1 = require("../config/context");
const error_1 = require("../types/error");
/** "user/OWN_UPDATE" gibi son segmentten OWN_* algılar. */
function isOwnPermission(permission, ownerPrefix = 'OWN_') {
    const actionSegment = permission.split('/').pop() ?? '';
    return actionSegment.toUpperCase().startsWith(ownerPrefix.toUpperCase());
}
/**
 * Örnek izinler:
 * - "user/UPDATE"
 * - "user/OWN_UPDATE"  -> sahiplik gerektirir (ctx.userId === ownerId) + izin match
 * - "trade/OWN_CANCEL" -> sahiplik gerektirir
 */
function checkPermission(permission, { ownerId, ownerPrefix = 'OWN_', allowRoles = [] } = {}) {
    const ctx = (0, context_1.getSecureContext)();
    if (!ctx)
        return false;
    // 1) Süper admin
    if (ctx.roles.includes('SUPER_ADMIN'))
        return true;
    const own = isOwnPermission(permission, ownerPrefix);
    if (own) {
        // OWN izinleri için önce sahiplik zorunlu
        if (!ownerId)
            return false;
        if (String(ctx.userId) !== String(ownerId))
            return false;
        // Sahiplik sağlandı — ya role ya explicit OWN izni yeterli
        const hasRole = ctx.roles.some(r => allowRoles.includes(r));
        const hasExplicit = ctx.permissions.includes(permission);
        return hasRole || hasExplicit;
    }
    // OWN olmayan izinler: role veya explicit permission yeterli
    if (ctx.roles.some(r => allowRoles.includes(r)))
        return true;
    return ctx.permissions.includes(permission);
}
/**
 * checkPermission başarısızsa HttpError fırlatır.
 * - Context yoksa 401 Unauthorized
 * - Yetki yoksa 403 Forbidden
 */
function ensurePermission(permission, opts = {}) {
    const ctx = (0, context_1.getSecureContext)();
    if (!ctx) {
        throw new error_1.HttpError(401, 'Unauthorized', {
            permission,
            reason: 'NO_CONTEXT',
        });
    }
    // Önce dene: geçtiyse erken çık (gereksiz hesap yok)
    if (checkPermission(permission, opts))
        return;
    const { ownerId, ownerPrefix = 'OWN_', allowRoles = [] } = opts;
    // Buradan sonrası sadece başarısızlıkta çalışır
    const own = isOwnPermission(permission, ownerPrefix);
    const details = {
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
        }
        else if (String(ctx.userId) !== String(ownerId)) {
            details.reason = 'OWNER_MISMATCH';
        }
        else {
            // Sahiplik sağlanmış, o halde explicit OWN_* izni eksik
            details.reason = 'MISSING_OWN_PERMISSION';
        }
    }
    else {
        // Ne rol ne de düz permission yeterli
        details.reason = 'MISSING_PERMISSION_OR_ROLE';
        details.allowRolesTried = allowRoles;
    }
    throw new error_1.HttpError(403, 'Forbidden', details);
}
async function runAs(fn, role = 'SUPER_ADMIN') {
    const current = (0, context_1.getSecureContext)();
    if (!current) {
        throw new error_1.HttpError(401, 'Unauthorized', { reason: 'NO_CONTEXT' });
    }
    // Rolü bir kere ekle (duplicate olmasın)
    const elevatedRoles = current.roles.includes(role) ? current.roles : [...current.roles, role];
    const elevatedCtx = {
        ...current,
        roles: elevatedRoles,
    };
    // setSecureContext(ALS.run) yeni bir asenkron kapsam açar.
    // try/finally'e gerek yok; kapsam bittiğinde otomatik eski bağlama döner.
    return (0, context_1.setSecureContext)(elevatedCtx, async () => {
        return await fn();
    });
}
/**
 * Mevcut güvenlik bağlamındaki (context) kullanıcının belirli bir role (veya SUPER_ADMIN)
 * sahip olup olmadığını kontrol eder.
 * @param roleName Kontrol edilecek rol (örn: "ADMIN")
 * @returns {boolean} Role sahipse true, değilse false.
 */
function hasRole(roleName) {
    const ctx = (0, context_1.getSecureContext)();
    if (!ctx)
        return false;
    if (ctx.roles.includes('SUPER_ADMIN'))
        return true;
    return ctx.roles.includes(roleName);
}
//# sourceMappingURL=permission.service.js.map