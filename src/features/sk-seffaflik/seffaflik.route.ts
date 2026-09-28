/**
 * `/sk/transparency/*` — oyun içi defterin günlük toplamı (M3 · S4-D, 2026-09-28).
 * Kapı: `SK_TRANSPARENCY_ENABLED` (`sk.kimlikli.route.ts`), kapalıyken 404.
 * DTO tablosu Server DURUM › M3 · S4-D.
 */
import { NextFunction, Response, Router } from 'express';

import { HttpError } from '../../core/types/error';
import { AuthRequest } from '../../core/types/request';
import { seffaflik, seffaflikGunu } from './seffaflik.service';

export const SK_TRANSPARENCY_BAYRAGI = 'SK_TRANSPARENCY_ENABLED';

const sar =
  (f: (req: AuthRequest) => Promise<unknown>) =>
  async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.user?.uid) throw new HttpError(401, 'Unauthorized');
      res.json(await f(req));
    } catch (error) {
      next(error);
    }
  };

const router = Router();

/**
 * @openapi
 * /sk/transparency:
 *   get:
 *     summary: Oyun içi defter — bugün (canlı, imzasız) + son 30 günün imzalı günlük toplamları
 *     description: >
 *       Her sayı EconomyMutation toplamıdır (kapsam: idempotencyKey öneki sk-, gün UTC) ve trace
 *       satırlarında türünü ve satır sayısını taşır. burnedUsd = o gün kapanan SK pozisyonlarının
 *       maliyetleri. keysMinted null = ölçülmedi. Buyback / USDC rezerv / adresler Faz 3: bu uçta yok.
 *     tags: [SK]
 *     responses:
 *       200: { description: "{ scope:{ledger,keyPrefix,timezone,days}, today: DayDTO(partial:true), days: DayDTO[], at }" }
 *       404: { description: SK_TRANSPARENCY_ENABLED kapalı }
 */
router.get('/', sar(() => seffaflik()));

/**
 * @openapi
 * /sk/transparency/day/{day}:
 *   get:
 *     summary: Bir UTC gününün tam izi (tür başına satır, imza)
 *     tags: [SK]
 *     parameters:
 *       - { in: path, name: day, required: true, schema: { type: string, example: '2026-09-28' } }
 *     responses:
 *       200: { description: "{ scope, day: DayDTO } — bugün ise partial:true, imzasız" }
 *       400: { description: DAY_INVALID }
 *       404: { description: DAY_NOT_FOUND (gelecek gün ya da defter satırı yok) }
 */
router.get('/day/:day', sar((req) => seffaflikGunu(String(req.params.day))));

export default router;
