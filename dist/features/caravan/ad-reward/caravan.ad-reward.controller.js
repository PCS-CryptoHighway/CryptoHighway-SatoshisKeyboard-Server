"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ssvCallbackHandler = void 0;
const caravan_ad_reward_service_1 = require("./caravan.ad-reward.service");
const logger_1 = __importDefault(require("../../../core/config/logger"));
/**
 * GET /caravan/ad-reward/callback
 * AdMob SSV (Server-Side Verification) callback.
 * Google bu endpoint'i reklamı izleyen kullanıcı ödül kazandığında çağırır.
 * Auth middleware'i OLMADAN çalışır — Google'ın isteği.
 * Mutlaka 200 dönmeli, aksi hâlde Google tekrar dener.
 */
const ssvCallbackHandler = async (req, res, next) => {
    try {
        const query = req.query;
        const { key_id, signature } = query;
        if (!key_id || !signature) {
            logger_1.default.warn('caravan.ad-reward.ssv.missing-params', { query });
            return res.status(400).send('Missing signature params');
        }
        // Production: Google imzasını doğrula
        // Dev/test ortamında imza doğrulamasını atla
        if (process.env.NODE_ENV === 'production') {
            const rawQuery = req.url.split('?')[1] ?? '';
            await (0, caravan_ad_reward_service_1.verifySsvSignature)(rawQuery, key_id, signature);
        }
        else {
            logger_1.default.debug('caravan.ad-reward.ssv.skip-verify (non-production)');
        }
        await (0, caravan_ad_reward_service_1.processAdReward)(query);
        // AdMob 200 beklediği için her zaman 200 dön
        res.status(200).send('OK');
    }
    catch (error) {
        logger_1.default.error('caravan.ad-reward.ssv.error', error);
        // Google tekrar denemesini önlemek için hatayı swallow et ama logla
        res.status(200).send('OK');
    }
};
exports.ssvCallbackHandler = ssvCallbackHandler;
//# sourceMappingURL=caravan.ad-reward.controller.js.map