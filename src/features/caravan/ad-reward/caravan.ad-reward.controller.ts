import { Request, Response, NextFunction } from 'express';
import { verifySsvSignature, processAdReward, SsvQuery } from './caravan.ad-reward.service';
import logger from '../../../core/config/logger';

function shouldSkipSsvVerification(): boolean {
  return ['1', 'true'].includes((process.env.ALLOW_INSECURE_ADMOB_SSV ?? '').toLowerCase());
}

/**
 * GET /caravan/ad-reward/callback
 * AdMob SSV (Server-Side Verification) callback.
 * This route stays public because Google calls it directly without auth headers.
 * It should still return HTTP 200 so AdMob does not keep retrying the callback.
 */
export const ssvCallbackHandler = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const query = req.query as unknown as SsvQuery;
    const { key_id, signature } = query;

    if (!key_id || !signature) {
      logger.warn('caravan.ad-reward.ssv.missing-params', { query });
      return res.status(400).send('Missing signature params');
    }

    const rawQuery = req.url.split('?')[1] ?? '';

    if (shouldSkipSsvVerification()) {
      logger.warn('caravan.ad-reward.ssv.skip-verify', {
        nodeEnv: process.env.NODE_ENV,
      });
    } else {
      await verifySsvSignature(rawQuery, key_id, signature);
    }

    await processAdReward(query);
    res.status(200).send('OK');
  } catch (error) {
    logger.error('caravan.ad-reward.ssv.error', error);
    res.status(200).send('OK');
  }
};
