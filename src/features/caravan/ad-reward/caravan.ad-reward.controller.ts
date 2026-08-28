import { Request, Response, NextFunction } from 'express';
import {
  verifySsvSignature,
  processAdReward,
  getAdPlacementStatuses,
  SsvQuery,
} from './caravan.ad-reward.service';
import { getSecureContext } from '../../../core/config/context';
import { HttpError } from '../../../core/types/error';
import logger from '../../../core/config/logger';

/**
 * 🔴 İMZA ATLAMA — ÜRETİMDE YAPISAL OLARAK İMKÂNSIZ (2026-08-28).
 *
 * Eski hâli YALNIZ `ALLOW_INSECURE_ADMOB_SSV`e bakıyordu; `NODE_ENV`
 * kontrolü YOKTU. Bu uç **public** (Google auth başlığı göndermez) ve
 * `processAdReward` Gold veriyor ⇒ o env değişkeni prod'a bir kez sızarsa
 * uç, **imzasız Gold basan** bir yüzeye dönüşürdü: `custom_data`ya herhangi
 * bir userId yazan herkes ödül alırdı.
 *
 * ⚠ Ölçüldü (2026-08-28): prod'da değişken SET DEĞİL ve `NODE_ENV=production`
 * ⇒ kaçış bugün KAPALI. Yani bu canlı bir kusur değil, **tek satırlık bir
 * kazaya açık kapıydı**. Kapı artık ortamla çivili: geliştirme kolaylığı
 * kalır, üretimde ihtimal SIFIRA iner.
 */
function shouldSkipSsvVerification(): boolean {
  if (process.env.NODE_ENV === 'production') return false;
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

/**
 * GET /caravan/ad-reward/status  (authenticated)
 *
 * BLOKER-3 — reklam rayının kesinlik eşiği 0'dı: kart cap'i, kalan hakkı ve
 * abone-bastırmayı BİLMEDEN çiziliyordu. Bu uç, grant yolunun kullandığı
 * kapıların aynısını okuyup istemciye söyler.
 *
 * İstemci sözleşmesi: cevap gelmezse KART RENDER EDİLMEZ. Sayı uydurmak
 * yasak, susmak serbest.
 */
export const adRewardStatusHandler = async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const ctx = getSecureContext();
    if (!ctx) throw new HttpError(401, 'Unauthorized');
    const data = await getAdPlacementStatuses(ctx.userId);
    res.status(200).json({ data });
  } catch (error) {
    next(error);
  }
};
