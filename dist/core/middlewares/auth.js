"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.authenticator = authenticator;
const firebase_1 = __importDefault(require("../config/firebase"));
const error_1 = require("../types/error");
const logger_1 = __importDefault(require("../config/logger"));
const db_1 = __importDefault(require("../config/db"));
const context_1 = require("../config/context");
const mission_progress_service_1 = require("../../features/mission/mission.progress.service");
/**
 * Verilen kullanıcı için roller ve izinlerden oluşan `SecurityContext` üretir.
 *
 * @param userId Firebase UID
 */
async function getSecurityContext(userId) {
    const userRoles = await db_1.default.userRole.findMany({
        where: { userId },
        include: { role: true },
    });
    const roles = userRoles.map(ur => ur.role.name);
    const roleIds = userRoles.map(ur => ur.roleId);
    const rolePermissions = await db_1.default.rolePermission.findMany({
        where: { roleId: { in: roleIds } },
        include: { permission: true },
    });
    const permissions = rolePermissions.map(rp => `${rp.permission.resourceName}/${rp.permission.action}`);
    const ctx = {
        userId,
        roles,
        permissions,
    };
    return ctx;
}
/**
 * Firebase ID token doğrulaması yapan kimlik doğrulama middleware'i.
 * Doğrulama başarılıysa `SecurityContext` kurar ve istek yaşam döngüsüne bağlar.
 *
 * Zero Tolerance: Suspended kullanıcılar için 403 döner.
 */
async function authenticator(req, _res, next) {
    logger_1.default.debug('auth.incoming.request', { path: req.originalUrl, ip: req.ip });
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return next(new error_1.HttpError(401, 'Unauthorized', { path: req.originalUrl }));
    }
    const token = authHeader.split(' ')[1];
    try {
        const decodedToken = await firebase_1.default.auth().verifyIdToken(token);
        // Zero Tolerance: Suspended kullanıcı kontrolü
        const user = await db_1.default.user.findUnique({
            where: { id: decodedToken.uid },
            select: { isSuspended: true },
        });
        if (user?.isSuspended) {
            logger_1.default.warn('auth.suspended_user_blocked', {
                userId: decodedToken.uid,
                path: req.originalUrl,
            });
            return next(new error_1.HttpError(403, 'Account suspended due to refund debt. Contact support.', { userId: decodedToken.uid }, 'ACCOUNT_SUSPENDED'));
        }
        req.user = decodedToken;
        // 2026-05-05 — Daily streak gateway. User spec: günde herhangi bir action
        // = +1 streak. ensureDailyStreak in-memory cache + idempotent recordActivity
        // ile günde bir kez DB'ye dokunur. Fire-and-forget — auth path bloklanmaz.
        void (0, mission_progress_service_1.ensureDailyStreak)(decodedToken.uid);
        const ctx = await getSecurityContext(decodedToken.uid);
        (0, context_1.setSecureContext)(ctx, async () => next());
    }
    catch (error) {
        return next(new error_1.HttpError(401, 'Unauthorized access', { error, path: req.originalUrl }));
    }
}
//# sourceMappingURL=auth.js.map