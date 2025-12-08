"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.balanceField = balanceField;
exports.reservedField = reservedField;
exports.buildChallengeMessage = buildChallengeMessage;
const error_1 = require("../../core/types/error");
function balanceField(currency) {
    if (currency === 'USD')
        return 'usdBalance';
    if (currency === 'GOLD')
        return 'goldBalance';
    if (currency === 'PCS')
        return 'pcsBalance';
    throw new error_1.HttpError(400, `Unsupported currency: ${currency}`);
}
function reservedField(currency) {
    if (currency === 'USD')
        return 'usdReserved';
    if (currency === 'GOLD')
        return 'goldReserved';
    if (currency === 'PCS')
        return 'pcsReserved';
    throw new error_1.HttpError(400, `Unsupported currency: ${currency}`);
}
function buildChallengeMessage(args) {
    const { appName, userId, publicKey, nonce, issuedAt, expiresAt } = args;
    return [
        `${appName} Wallet Link`,
        `User: ${userId}`,
        `Wallet: ${publicKey}`,
        `Nonce: ${nonce}`,
        `IssuedAt: ${issuedAt.toISOString()}`,
        `ExpiresAt: ${expiresAt.toISOString()}`,
    ].join('\n');
}
//# sourceMappingURL=wallet.utils.js.map