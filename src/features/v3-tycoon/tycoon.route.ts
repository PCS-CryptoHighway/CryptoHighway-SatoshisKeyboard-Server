import { Router } from 'express';
import { claimPassiveHarvestHandler, previewPassiveHarvestHandler } from './tycoon.controller';

const router = Router();

/**
 * @openapi
 * /v3/tycoon/overload:
 *   post:
 *     summary: Pasif hasadı topla (para hareket eder)
 *     tags: [Tycoon]
 *     responses:
 *       200:
 *         description: Hasat sonucu (claimed · amount · offlineHours · oran meta)
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.post('/overload', claimPassiveHarvestHandler);

/**
 * @openapi
 * /v3/tycoon/overload/preview:
 *   get:
 *     summary: Pasif hasat önizlemesi — SALT-OKUR, hiçbir yazma yapmaz
 *     description: >
 *       "Ne birikti" sorusunun parayı tahsil ETMEDEN cevabı. `lastTycoonClaimAt`
 *       ilerletilmez, havuz bakiyesi değişmez, `EconomyMutation` satırı doğmaz.
 *       Tutar POST /v3/tycoon/overload ile AYNI saf fonksiyondan gelir
 *       (`hesaplaBirikim`); iki uç ayrışamaz. Adlandırma emsali:
 *       `GET /active-intel/harvest-profits/preview`.
 *     tags: [Tycoon]
 *     responses:
 *       200:
 *         description: Bekleyen birikim + oran + tavan
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 data:
 *                   type: object
 *                   properties:
 *                     pendingAmount:
 *                       type: string
 *                       description: Şu an toplansa ödenecek P1X (claim ile birebir)
 *                     offlineHours:
 *                       type: number
 *                     capped:
 *                       type: boolean
 *                       description: Ham süre 12 saatlik tavana ulaştı mı
 *                     baselineAt:
 *                       type: string
 *                       format: date-time
 *                     calculatedAt:
 *                       type: string
 *                       format: date-time
 *                     ratePerHour:
 *                       type: string
 *                     maxHours:
 *                       type: number
 */
router.get('/overload/preview', previewPassiveHarvestHandler);

export default router;
