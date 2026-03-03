"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ALL_POOLS = void 0;
exports.buildChallengeMessage = buildChallengeMessage;
/** Tüm havuz türleri (iterasyon için). */
exports.ALL_POOLS = ['MAIN', 'ACTIVITY', 'TERMINAL', 'MARKET'];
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