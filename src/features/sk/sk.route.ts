/**
 * `/sk` — kimlik ÖNCESİ iki uç (M1-B1, 2026-09-21)
 *
 * Kayıt yeri `app.ts`te `app.use(authenticator)` satırının **ÜSTÜdür**:
 * uyanış (M1-C) bu iki cevabı oturum açılmadan önce ister. Bu yüzden
 * kullanıcı-bazlı hiçbir şey dönmez (bkz. `sk.service.ts` başlığı).
 *
 * Bütün yüzey tek bayrağın arkasında: kapalıyken **404** (gerekçe serviste).
 */
import { Router } from 'express';

import { bootstrapHandler, skKapisi, timeHandler } from './sk.controller';

const router = Router();

// Kapı ROUTER düzeyinde: yeni bir `/sk` ucu eklendiğinde onu bayrağın
// arkasına koymayı HATIRLAMAK gerekmesin. Unutulabilen koruma, koruma değildir.
router.use(skKapisi);

/**
 * @openapi
 * /sk/time:
 *   get:
 *     summary: Sunucu saati (Satoshi's Keyboard · kimlik öncesi)
 *     tags: [SK]
 *     security: []
 *     responses:
 *       200:
 *         description: Sunucunun kendi saati
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 iso: { type: string, format: date-time }
 *                 epochMs: { type: integer, format: int64 }
 *       404:
 *         description: SK yüzeyi kapalı (bayrak kapalı doğar)
 */
router.get('/time', timeHandler);

/**
 * @openapi
 * /sk/bootstrap:
 *   get:
 *     summary: Uyanışın ilk isteği — saat, SK bayrakları, iOS sürümü
 *     tags: [SK]
 *     security: []
 *     responses:
 *       200:
 *         description: Yalnız gerçekten var olan veri; kayıt yoksa alan null
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 time:
 *                   type: object
 *                   properties:
 *                     iso: { type: string, format: date-time }
 *                     epochMs: { type: integer, format: int64 }
 *                 globalFlags:
 *                   type: object
 *                   additionalProperties: { type: boolean }
 *                 ios:
 *                   nullable: true
 *                   type: object
 *                   properties:
 *                     minVersion: { type: string }
 *                     currentVersion: { type: string }
 *       404:
 *         description: SK yüzeyi kapalı (bayrak kapalı doğar)
 */
router.get('/bootstrap', bootstrapHandler);

export default router;
