"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.requirePermission = requirePermission;
const permission_service_1 = require("../services/permission.service");
const error_1 = require("../types/error");
/**
 * Router'larda kullanmak için permission middleware.
 *
 * @param permission izin bilgisi - hangi izne ihtiyacı olduğu (örn: "role/CREATE")
 * @param allowRoles string[] (opsiyonel) - Direkt izin verilecek roller (örn: ["ADMIN"])
 */
function requirePermission(permission, allowRoles = []) {
    return (req, res, next) => {
        if (!(0, permission_service_1.checkPermission)(permission)) {
            const error = new error_1.HttpError(403, 'Forbidden');
            return next(error);
        }
        next();
    };
}
//# sourceMappingURL=permission.js.map