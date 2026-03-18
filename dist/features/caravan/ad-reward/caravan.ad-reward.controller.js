"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ssvCallbackHandler = void 0;
const caravan_ad_reward_service_1 = require("./caravan.ad-reward.service");
const logger_1 = __importDefault(require("../../../core/config/logger"));
function shouldSkipSsvVerification() {
    return ['1', 'true'].includes((process.env.ALLOW_INSECURE_ADMOB_SSV ?? '').toLowerCase());
}
/**
 * GET /caravan/ad-reward/callback
 * AdMob SSV (Server-Side Verification) callback.
 * This route stays public because Google calls it directly without auth headers.
 * It should still return HTTP 200 so AdMob does not keep retrying the callback.
 */
const ssvCallbackHandler = async (req, res, next) => {
    try {
        const query = req.query;
        const { key_id, signature } = query;
        if (!key_id || !signature) {
            logger_1.default.warn('caravan.ad-reward.ssv.missing-params', { query });
            return res.status(400).send('Missing signature params');
        }
        const rawQuery = req.url.split('?')[1] ?? '';
        if (shouldSkipSsvVerification()) {
            logger_1.default.warn('caravan.ad-reward.ssv.skip-verify', {
                nodeEnv: process.env.NODE_ENV,
            });
        }
        else {
            await (0, caravan_ad_reward_service_1.verifySsvSignature)(rawQuery, key_id, signature);
        }
        await (0, caravan_ad_reward_service_1.processAdReward)(query);
        res.status(200).send('OK');
    }
    catch (error) {
        logger_1.default.error('caravan.ad-reward.ssv.error', error);
        res.status(200).send('OK');
    }
};
exports.ssvCallbackHandler = ssvCallbackHandler;
//# sourceMappingURL=caravan.ad-reward.controller.js.map