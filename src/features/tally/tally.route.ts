/**
 * THE TALLY — çetelenin uçları.
 *
 * ⚠ BAYRAK YOK, BİLEREK. Beslendiği dört kanal da uçtan uca bayraksızdır ve
 * ölçüldü: `longestChainCount` (mission.progress) · `gildedAt`
 * (identity-mastery) · `acquisition` (item) · kimlik setleri (leaderboard).
 * Karanlığı ölçülemeyen bir bayrağa yaslanan içerik doğduğu gün ölü olabilir
 * — `defter.route.ts` aynı gerekçeyle bayraksız doğdu.
 */
import { Router } from 'express';
import { drawSigilHandler, getTallyHandler } from './tally.controller';

const router = Router();

/**
 * @openapi
 * /tally:
 *   get:
 *     summary: THE TALLY — vuruş toplamı, kalıcı izler, çekilmiş nişanlar
 *     tags: [Tally]
 *     responses:
 *       200:
 *         description: strokes · events · drawn · ceiling · knots
 */
router.get('/', getTallyHandler);

/**
 * @openapi
 * /tally/draw:
 *   post:
 *     summary: Bir nişanı çek — eşik sunucuda doğrulanır, çekim idempotent
 *     tags: [Tally]
 *     responses:
 *       200:
 *         description: Çekildi ya da (daha önce çekilmişse) tekrar
 *       400:
 *         description: Düğüme ulaşılmadı ya da düğüm geçersiz
 */
router.post('/draw', drawSigilHandler);

export default router;
