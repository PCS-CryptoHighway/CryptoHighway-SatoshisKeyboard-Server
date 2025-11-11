"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.requirePermission = requirePermission;
const permission_service_1 = require("../services/permission.service");
/**
 * Router'larda kullanmak için permission middleware.
 *
 * @param permission izin bilgisi - hangi izne ihtiyacı olduğu (örn: "role/CREATE")
 * @param allowRoles string[] (opsiyonel) - Direkt izin verilecek roller (örn: ["ADMIN"])
 */
function requirePermission(permission, allowRoles = []) {
    return (req, res, next) => {
        try {
            (0, permission_service_1.ensurePermission)(permission, { allowRoles });
            next();
        }
        catch (error) {
            next(error);
        }
    };
}
//# sourceMappingURL=permission.js.map