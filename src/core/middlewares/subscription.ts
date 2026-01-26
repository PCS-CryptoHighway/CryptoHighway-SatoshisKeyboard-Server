import { NextFunction, Response } from 'express';
import { AuthRequest } from '../types/request';
import { HttpError } from '../types/error';
import { getSecureContext } from '../config/context';
import { getUserActiveSubscription } from '../../features/subscription/subscription.service';
import logger from '../config/logger';

type SubscriptionMiddlewareOptions = {
  /**
   * Minimum tier level gereksinimi (opsiyonel)
   * Örn: 2 ise, tierLevel >= 2 olan abonelikler geçerli
   */
  minTierLevel?: number;
  /**
   * Hata mesajı (opsiyonel)
   */
  errorMessage?: string;
};

/**
 * Abonelik kontrolü yapan middleware.
 * 
 * Kullanım örnekleri:
 * - router.post('/premium-feature', requireSubscription(), handler)
 * - router.post('/vip-feature', requireSubscription({ minTierLevel: 2 }), handler)
 * 
 * NOT: Bu middleware sadece abonelik kontrolü yapar, permission kontrolü route seviyesinde yapılmalıdır.
 */
export function requireSubscription(options: SubscriptionMiddlewareOptions = {}) {
  const { minTierLevel, errorMessage } = options;

  return async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const ctx = getSecureContext();
      if (!ctx) {
        throw new HttpError(401, 'Unauthorized', { reason: 'NO_CONTEXT' });
      }

      const userId = ctx.userId;
      const subscription = await getUserActiveSubscription(userId);

      // Abonelik yoksa
      if (!subscription) {
        logger.warn('subscription.required.missing', { userId });
        throw new HttpError(
          403,
          errorMessage || 'This feature requires an active subscription',
          {
            reason: 'SUBSCRIPTION_REQUIRED',
            userId,
          },
        );
      }

      // Tier level kontrolü
      if (minTierLevel !== undefined && subscription.subscriptionPlan.tierLevel < minTierLevel) {
        logger.warn('subscription.tier.insufficient', {
          userId,
          currentTier: subscription.subscriptionPlan.tierLevel,
          requiredTier: minTierLevel,
        });
        throw new HttpError(
          403,
          errorMessage || `This feature requires subscription tier level ${minTierLevel} or higher`,
          {
            reason: 'INSUFFICIENT_TIER_LEVEL',
            userId,
            currentTier: subscription.subscriptionPlan.tierLevel,
            requiredTier: minTierLevel,
          },
        );
      }

      // Abonelik geçerli, devam et
      logger.debug('subscription.check.passed', {
        userId,
        subscriptionId: subscription.id,
        tierLevel: subscription.subscriptionPlan.tierLevel,
      });
      next();
    } catch (error) {
      next(error);
    }
  };
}

