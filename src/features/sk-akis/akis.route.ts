/**
 * `/sk/flow/*` — perps akışı (M3 · S4-D, 2026-09-28). Kapı: `SK_FLOW_ENABLED`
 * (`sk.kimlikli.route.ts` mount satırı), kapalıyken 404. DTO tablosu Server
 * DURUM › M3 · S4-D; web K10 ve iOS aynı sözleşmeyi okur.
 */
import { NextFunction, Response, Router } from 'express';

import { HttpError } from '../../core/types/error';
import { AuthRequest } from '../../core/types/request';
import { akis, akisLikidasyonlari, akisToplamlari } from './akis.service';

export const SK_FLOW_BAYRAGI = 'SK_FLOW_ENABLED';

const sar =
  (f: () => Promise<unknown>) =>
  async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.user?.uid) throw new HttpError(401, 'Unauthorized');
      res.json(await f());
    } catch (error) {
      next(error);
    }
  };

const router = Router();

/**
 * @openapi
 * /sk/flow:
 *   get:
 *     summary: Perps akışı — şu an açık büyük SK pozisyonları + son 10 dk büyük likidasyonlar (kimliksiz)
 *     description: >
 *       Yalnız bu oyunun gerçek oyuncuları (ActiveMission SK_1, Fun/Ranked). Büyük = boyut ≥ threshold.usd
 *       (EPMAMFDP: başlangıç paketi × Fun kaldıracı ÷ 10). Satır kimlik taşımaz; boyut bant olarak gelir.
 *       Kimse yoksa items boş — sayı uydurulmaz.
 *     tags: [SK]
 *     responses:
 *       200: { description: "{ threshold:{usd,op,sourceCode}, items:[{id,kind:open|liquidation,marketId,side,mode,leverage,band:{minUsd,maxUsd},at}], liq10m:{longs,shorts,count}, windowMs, at }" }
 *       404: { description: SK_FLOW_ENABLED kapalı }
 */
router.get('/', sar(() => akis()));

/**
 * @openapi
 * /sk/flow/totals:
 *   get:
 *     summary: Açık büyük pozisyon SAYILARI (taraf ve pazar) + son 10 dk likidasyon toplamı
 *     tags: [SK]
 *     responses:
 *       200: { description: "{ threshold, open:{count,longs,shorts}, byMarket:[{marketId,longs,shorts}], liq10m:{longs,shorts,count}, windowMs, at }" }
 */
router.get('/totals', sar(() => akisToplamlari()));

/**
 * @openapi
 * /sk/flow/liquidations:
 *   get:
 *     summary: Son 24 saatin büyük likidasyonları (en yeni önce, en çok 20) — sohbetteki sistem satırlarının kaynağı
 *     tags: [SK]
 *     responses:
 *       200: { description: "{ threshold, items:[{id,kind:liquidation,marketId,side,mode,leverage,band,at}], sinceMs, at }" }
 */
router.get('/liquidations', sar(() => akisLikidasyonlari()));

export default router;
