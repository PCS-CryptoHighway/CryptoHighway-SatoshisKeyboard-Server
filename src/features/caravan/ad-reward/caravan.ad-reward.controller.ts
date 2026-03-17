import { Request, Response, NextFunction } from 'express';
import { verifySsvSignature, processAdReward, SsvQuery } from './caravan.ad-reward.service';
import logger from '../../../core/config/logger';

/**
 * GET /caravan/ad-reward/callback
 * AdMob SSV (Server-Side Verification) callback.
 * Google bu endpoint'i reklamı izleyen kullanıcı ödül kazandığında çağırır.
 * Auth middleware'i OLMADAN çalışır — Google'ın isteği.
 * Mutlaka 200 dönmeli, aksi hâlde Google tekrar dener.
 */
export const ssvCallbackHandler = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const query = req.query as unknown as SsvQuery;
    const { key_id, signature } = query;

    if (!key_id || !signature) {
      logger.warn('caravan.ad-reward.ssv.missing-params', { query });
      return res.status(400).send('Missing signature params');
    }

    // Production: Google imzasını doğrula
    // Dev/test ortamında imza doğrulamasını atla
    if (process.env.NODE_ENV === 'production') {
      const rawQuery = req.url.split('?')[1] ?? '';
      await verifySsvSignature(rawQuery, key_id, signature);
    } else {
      logger.debug('caravan.ad-reward.ssv.skip-verify (non-production)');
    }

    await processAdReward(query);

    // AdMob 200 beklediği için her zaman 200 dön
    res.status(200).send('OK');
  } catch (error) {
    logger.error('caravan.ad-reward.ssv.error', error);
    // Google tekrar denemesini önlemek için hatayı swallow et ama logla
    res.status(200).send('OK');
  }
};
