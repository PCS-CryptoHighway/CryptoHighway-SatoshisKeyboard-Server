"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.validate = validate;
// utils/validate.ts
const zod_1 = require("zod");
const error_1 = require("../core/types/error");
/**
 * Zod şemasına göre veriyi doğrular ve parse eder.
 * Başarısız olursa 400 HttpError fırlatır, detayları `errors` alanında taşır.
 *
 * @param schema Zod şeması
 * @param data Doğrulanacak veri
 * @returns Şemadan çıkarılan tipte parse edilmiş değer
 * @throws HttpError 400 doğrulama hatası durumunda
 */
function validate(schema, data) {
    try {
        return schema.parse(data);
    }
    catch (error) {
        if (error instanceof zod_1.ZodError) {
            const issues = error.errors.map(i => `${i.path.join('.')}: ${i.message}`).join('; ');
            throw new error_1.HttpError(400, issues, { errors: error.errors });
        }
        throw error;
    }
}
//# sourceMappingURL=validate.js.map