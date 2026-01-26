"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.requireSubscription = requireSubscription;
const error_1 = require("../types/error");
const context_1 = require("../config/context");
const subscription_service_1 = require("../../features/subscription/subscription.service");
const logger_1 = __importDefault(require("../config/logger"));
/**
 * Abonelik kontrolü yapan middleware.
 *
 * Kullanım örnekleri:
 * - router.post('/premium-feature', requireSubscription(), handler)
 * - router.post('/vip-feature', requireSubscription({ minTierLevel: 2 }), handler)
 *
 * NOT: Bu middleware sadece abonelik kontrolü yapar, permission kontrolü route seviyesinde yapılmalıdır.
 */
function requireSubscription(options = {}) {
    const { minTierLevel, errorMessage } = options;
    return async (req, res, next) => {
        try {
            const ctx = (0, context_1.getSecureContext)();
            if (!ctx) {
                throw new error_1.HttpError(401, 'Unauthorized', { reason: 'NO_CONTEXT' });
            }
            const userId = ctx.userId;
            const subscription = await (0, subscription_service_1.getUserActiveSubscription)(userId);
            // Abonelik yoksa
            if (!subscription) {
                logger_1.default.warn('subscription.required.missing', { userId });
                throw new error_1.HttpError(403, errorMessage || 'This feature requires an active subscription', {
                    reason: 'SUBSCRIPTION_REQUIRED',
                    userId,
                });
            }
            // Tier level kontrolü
            if (minTierLevel !== undefined && subscription.subscriptionPlan.tierLevel < minTierLevel) {
                logger_1.default.warn('subscription.tier.insufficient', {
                    userId,
                    currentTier: subscription.subscriptionPlan.tierLevel,
                    requiredTier: minTierLevel,
                });
                throw new error_1.HttpError(403, errorMessage || `This feature requires subscription tier level ${minTierLevel} or higher`, {
                    reason: 'INSUFFICIENT_TIER_LEVEL',
                    userId,
                    currentTier: subscription.subscriptionPlan.tierLevel,
                    requiredTier: minTierLevel,
                });
            }
            // Abonelik geçerli, devam et
            logger_1.default.debug('subscription.check.passed', {
                userId,
                subscriptionId: subscription.id,
                tierLevel: subscription.subscriptionPlan.tierLevel,
            });
            next();
        }
        catch (error) {
            next(error);
        }
    };
}
//# sourceMappingURL=subscription.js.map