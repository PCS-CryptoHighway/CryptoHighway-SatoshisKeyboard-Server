"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.validateApiKey = void 0;
const db_1 = __importDefault(require("../../core/config/db"));
const crypto_1 = __importDefault(require("crypto"));
const error_1 = require("../../core/types/error");
const logger_1 = __importDefault(require("../../core/config/logger"));
const calculateSaltLookup = (rawKey) => {
    return crypto_1.default.createHash('sha256').update(rawKey).digest('hex').slice(0, 16);
};
/**
 * API Anahtarını doğrulayan ve scope kontrolü yapan bir Express middleware'i oluşturan fabrika fonksiyonu.
 * @param requiredScopes Bu endpoint'e erişim için gerekli olan scope'ların (yetkilerin) listesi.
 */
const validateApiKey = (requiredScopes, apiKeyName) => {
    return async (req, res, next) => {
        try {
            const rawKey = req.headers[`x-api-key-${apiKeyName}`];
            logger_1.default.debug('validateApiKey.start', { rawKey, requiredScopes });
            if (!rawKey) {
                throw new error_1.HttpError(401, 'Unauthorized Request', undefined, error_1.ErrorCode.UNAUTHORIZED_REQUEST);
            }
            // Adım 1: Gelen anahtardan `saltLookup` değerini hesapla
            const saltLookup = calculateSaltLookup(rawKey);
            // Adım 2: Veritabanından anahtarı `saltLookup` ile bul
            const apiKey = await db_1.default.apiKey.findUnique({
                where: { saltLookup },
            });
            // Anahtar bulunamazsa veya temel kontrollerden geçemezse reddet
            if (!apiKey) {
                throw new error_1.HttpError(401, 'Unauthorized', undefined, error_1.ErrorCode.UNAUTHORIZED_REQUEST);
            }
            if (apiKey.revokedAt) {
                throw new error_1.HttpError(401, 'Unauthorized', undefined, error_1.ErrorCode.UNAUTHORIZED_REQUEST);
            }
            if (apiKey.expiresAt && apiKey.expiresAt < new Date()) {
                throw new error_1.HttpError(401, 'Unauthorized', undefined, error_1.ErrorCode.UNAUTHORIZED_REQUEST);
            }
            // Adım 3: Hash'leri zamanlama saldırılarına karşı güvenli bir şekilde karşılaştır
            const keyHashToCompare = crypto_1.default
                .createHash('sha256')
                .update(apiKey.salt + rawKey) // DB'deki salt + Gelen rawKey
                .digest('hex');
            const isKeyValid = crypto_1.default.timingSafeEqual(Buffer.from(apiKey.keyHash), Buffer.from(keyHashToCompare));
            if (!isKeyValid) {
                throw new error_1.HttpError(401, 'Unauthorized', undefined, error_1.ErrorCode.UNAUTHORIZED_REQUEST);
            }
            // Adım 4: Scope (Yetki) kontrolü
            const hasAllScopes = requiredScopes.every(scope => apiKey.scopes.includes(scope));
            if (!hasAllScopes) {
                throw new error_1.HttpError(403, 'Forbidden: Missing required scopes', undefined, error_1.ErrorCode.FORBIDDEN_REQUEST);
            }
            // Adım 5: Kullanım istatistiklerini güncelle (bu işlemi beklemeden de yapabiliriz)
            await db_1.default.apiKey
                .update({
                where: { id: apiKey.id },
                data: {
                    lastUsedAt: new Date(),
                    usageCount: {
                        increment: 1,
                    },
                },
            })
                .catch(err => {
                logger_1.default.warn('apikey.usage.update.failed', {
                    apiKeyId: apiKey.id,
                    error: String(err?.message ?? err),
                });
            });
            // Doğrulama başarılı. İsteğe bağlı olarak sonraki adımlarda kullanmak üzere
            // `req` objesine kullanıcı/anahtar bilgilerini ekleyebiliriz.
            // Örneğin: (req as any).apiKeyOwner = apiKey.owner;
            logger_1.default.info('validateApiKey.end', { apiKey, hasAllScopes });
            next();
        }
        catch (error) {
            next(error);
        }
    };
};
exports.validateApiKey = validateApiKey;
//# sourceMappingURL=photon.middleware.js.map