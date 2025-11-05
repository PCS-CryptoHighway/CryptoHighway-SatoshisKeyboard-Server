"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.validator = validator;
const zod_1 = require("zod");
const error_1 = require("../types/error");
/**
 * Zod tabanlı istek doğrulama middleware factory.
 * Şema doğrulaması başarısız olursa 400 döner.
 */
function validator(schema) {
    return (req, _res, next) => {
        try {
            schema.parse(req);
            next();
        }
        catch (e) {
            if (e instanceof zod_1.ZodError) {
                const issues = e.errors.map(i => `${i.path.join('.')}: ${i.message}`).join('; ');
                return next(new error_1.HttpError(400, issues, { errors: e.errors }));
            }
        }
    };
}
//# sourceMappingURL=validator.js.map