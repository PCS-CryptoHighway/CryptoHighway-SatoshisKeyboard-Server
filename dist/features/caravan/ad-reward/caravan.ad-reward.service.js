"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AD_REWARD_USD = void 0;
exports.extractSignedMessage = extractSignedMessage;
exports.verifySsvSignature = verifySsvSignature;
exports.processAdReward = processAdReward;
const client_1 = require("@prisma/client");
const library_1 = require("@prisma/client/runtime/library");
const crypto_1 = require("crypto");
const axios_1 = __importDefault(require("axios"));
const db_1 = __importDefault(require("../../../core/config/db"));
const memoryCore_service_1 = require("../../memoryCore/memoryCore.service");
const logger_1 = __importDefault(require("../../../core/config/logger"));
const error_1 = require("../../../core/types/error");
exports.AD_REWARD_USD = new library_1.Decimal('1000');
// Cache Google public keys for 1 hour.
let keyCache = null;
const KEY_CACHE_TTL_MS = 60 * 60 * 1000;
const ADMOB_KEYS_URL = 'https://www.gstatic.com/admob/reward/verifier-keys.json';
async function getAdMobPublicKey(keyId) {
    const now = Date.now();
    if (!keyCache || now - keyCache.fetchedAt > KEY_CACHE_TTL_MS) {
        const { data } = await axios_1.default.get(ADMOB_KEYS_URL);
        const keys = {};
        for (const k of data.keys) {
            keys[String(k.keyId)] = k.pem;
        }
        keyCache = { keys, fetchedAt: now };
        logger_1.default.debug('caravan.ad-reward.keys-refreshed');
    }
    const pem = keyCache.keys[keyId];
    if (!pem) {
        throw new error_1.HttpError(400, 'Unknown key_id', undefined, error_1.ErrorCode.VALIDATION_ERROR);
    }
    return pem;
}
function extractSignedMessage(rawQuery) {
    const signatureMarker = '&signature=';
    const signatureIndex = rawQuery.indexOf(signatureMarker);
    if (signatureIndex >= 0) {
        return rawQuery.slice(0, signatureIndex);
    }
    return rawQuery.startsWith('signature=') ? '' : rawQuery;
}
function decodeBase64Url(input) {
    const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
    const paddingLength = (4 - (normalized.length % 4)) % 4;
    return Buffer.from(`${normalized}${'='.repeat(paddingLength)}`, 'base64');
}
/**
 * AdMob signs the portion of the query string before the `signature` parameter.
 * `signature` and `key_id` are not part of the signed payload.
 */
async function verifySsvSignature(rawQuery, keyId, signature) {
    const message = extractSignedMessage(rawQuery);
    const pem = await getAdMobPublicKey(keyId);
    const verify = (0, crypto_1.createVerify)('SHA256');
    verify.update(message);
    verify.end();
    // AdMob provides a base64url-encoded DER ECDSA signature.
    const sigBuffer = decodeBase64Url(signature);
    const isValid = verify.verify({ key: pem, dsaEncoding: 'der' }, sigBuffer);
    if (!isValid) {
        throw new error_1.HttpError(400, 'Invalid SSV signature', undefined, error_1.ErrorCode.UNAUTHORIZED_REQUEST);
    }
}
async function processAdReward(query) {
    const { transaction_id, custom_data, reward_amount } = query;
    if (!transaction_id) {
        throw new error_1.HttpError(400, 'Missing transaction_id', undefined, error_1.ErrorCode.VALIDATION_ERROR);
    }
    const userId = custom_data;
    if (!userId) {
        throw new error_1.HttpError(400, 'Missing user id in custom_data', undefined, error_1.ErrorCode.VALIDATION_ERROR);
    }
    const existing = await db_1.default.memoryCoreTransaction.findFirst({
        where: {
            referenceId: transaction_id,
            referenceType: 'AD_REWARD',
        },
    });
    if (existing) {
        logger_1.default.warn('caravan.ad-reward.duplicate', { transaction_id, userId });
        return;
    }
    const amount = reward_amount ? new library_1.Decimal(reward_amount) : exports.AD_REWARD_USD;
    await db_1.default.$transaction(async (tx) => {
        await (0, memoryCore_service_1.depositFunds)(tx, { userId, amount, source: 'BALANCE' }, {
            type: client_1.MemoryCoreTransactionType.REWARD,
            referenceId: transaction_id,
            referenceType: 'AD_REWARD',
            description: `Rewarded ad: ${transaction_id}`,
        });
    });
    logger_1.default.info('caravan.ad-reward.success', {
        userId,
        amount: amount.toString(),
        transaction_id,
    });
}
//# sourceMappingURL=caravan.ad-reward.service.js.map