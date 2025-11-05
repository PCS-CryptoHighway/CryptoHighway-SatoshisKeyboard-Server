"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getVerificationKey = getVerificationKey;
exports.getResetTokenKey = getResetTokenKey;
/**
 * E-posta doğrulama kodu için Redis anahtarını üretir.
 *
 * @param email Kullanıcı e-postası
 * @returns string Redis key (örn: verification:example@x.com)
 */
function getVerificationKey(email) {
    return `verification:${email}`;
}
function getResetTokenKey(email) {
    return `reset-password:${email}`;
}
//# sourceMappingURL=redisKey.js.map