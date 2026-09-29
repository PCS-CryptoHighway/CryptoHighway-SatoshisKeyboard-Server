import { Router, type NextFunction, type Response } from 'express';
import { MergefallRules } from '@prisma/client';

import { AuthRequest } from '../../../core/types/request';
import { HttpError } from '../../../core/types/error';
import { skModulKapisi } from '../../sk/sk.controller';
import { finishBtcFall, kosuKuralSurumu, startBtcFall } from './v2.service';

/** Modül bayrağı (S5-0, kapalı doğar). Kapalıyken v2 uçları 404. */
export const SK_BTC_FALL_BAYRAGI = 'SK_BTC_FALL_ENABLED';

/**
 * BTC Fall v2 (M4 · S5-d). `mergefall.route.ts` bu router'ı eski uçlardan ÖNCE
 * bağlar; yol `/photon/mergefall/…` — yani `PHOTON_ENABLED` şemsiyesi ve
 * `validateApiKey` (başlıksız = birinci taraf, kullanıcı başına dakika sınırı)
 * bunun da önünde koşar.
 */
const router = Router();

/**
 * 1.3 UÇLARININ KORUMASI — eski `/:id/score` ve `/:id/finish` yalnız UNITY_13
 * satırını işler. SK_2 satırına eski uçla skor eklemek (istemci skoru) ya da
 * onu eski uçla bitirmek, v2 denetimini atlayıp ödeme almak olurdu → 409.
 * UNITY_13 satırı ve bulunamayan satır eski işleyiciye AYNEN geçer (davranış
 * ve hata gövdeleri 1.3'teki gibi).
 */
async function eskiUcKorumasi(req: AuthRequest, _res: Response, next: NextFunction) {
  try {
    if ((await kosuKuralSurumu(req.params.id)) === MergefallRules.SK_2) {
      throw new HttpError(409, 'This run uses the 2.0 rules; finish it on /v2', undefined, 'MERGEFALL_RULES');
    }
    next();
  } catch (error) {
    next(error);
  }
}
router.post(['/:id/score', '/:id/finish'], eskiUcKorumasi);

router.use('/v2', skModulKapisi(SK_BTC_FALL_BAYRAGI));

/**
 * @openapi
 * /photon/mergefall/v2/start:
 *   post:
 *     summary: BTC Fall v2 koşusu başlat (sunucu tohumu, SK_2)
 *     tags: [Mergefall]
 *     responses:
 *       201: { description: "{ data: { id, seed, rulesVersion: 'SK_2', startedAt, stock: { TOKEN_BURN, PUMP_IT, P2P_SWAP, DUST_SWEEP } } }" }
 *       404: { description: SK_BTC_FALL_ENABLED kapalı }
 */
router.post('/v2/start', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    res.status(201).json({ data: await startBtcFall({ userId: req.user?.uid ?? '' }) });
  } catch (error) {
    next(error);
  }
});

/**
 * @openapi
 * /photon/mergefall/v2/{id}/finish:
 *   post:
 *     summary: BTC Fall v2 bitir — olay defteri denetlenir, skoru sunucu sayar
 *     tags: [Mergefall]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [events]
 *             properties:
 *               events: { type: array, description: "['d',i,tier,x,t] · ['m',tier,t] · ['p',power,t,tier?,n?] (v2.denetim.ts)" }
 *     responses:
 *       200: { description: "{ data: { id, status, rulesVersion, valid, serverScore, voidReason, payoutP1x, powersUsed, summary, finishedAt } }" }
 *       400: { description: defter biçimi bozuk (koşu ACTIVE kalır) }
 *       409: { description: MERGEFALL_RACE (zaten bitti) · MERGEFALL_RULES (1.3 koşusu) }
 */
router.post('/v2/:id/finish', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const data = await finishBtcFall({ userId: req.user?.uid ?? '', mergefallId: req.params.id, events: req.body?.events });
    res.status(200).json({ data });
  } catch (error) {
    next(error);
  }
});

export default router;
