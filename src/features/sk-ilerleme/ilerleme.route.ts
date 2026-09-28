/**
 * `/sk` altındaki ilerleme uçları (M2 · S2-d, `M2-MIMARI-NOTU.md` §4.4)
 *
 * `sk.kimlikli.route.ts` bu router'ı TEK satırla bağlar (kendi bloğu;
 * S2-b/S2-c'nin mount satırlarıyla çakışmasın). Şemsiye ve kimlik oradan
 * gelir; her yüzey KENDİ bayrağının arkasındadır, kapalıysa 404:
 *   /streak → SK_STREAK_ENABLED · /trial → SK_TRIAL_ENABLED · /path → SK_GUIDE_ENABLED
 */
import { Router } from 'express';

import { validator } from '../../core/middlewares/validator';
import { skModulKapisi } from '../sk/sk.controller';
import { seriDurumuHandler, seriTalepHandler, seriTalepSchema } from './ilerleme.controller';

export const SK_SERI_BAYRAGI = 'SK_STREAK_ENABLED';
export const SK_DENEME_BAYRAGI = 'SK_TRIAL_ENABLED';
export const SK_REHBER_BAYRAGI = 'SK_GUIDE_ENABLED';

const router = Router();

router.use('/streak', skModulKapisi(SK_SERI_BAYRAGI));

/**
 * @openapi
 * /sk/streak:
 *   get:
 *     summary: SK günlük seri kartı — tek sayaç (CH currentStreak), günün gold'u, 7/30/100 taşları
 *     description: >
 *       `currentStreak` CH'nin `UserMissionProgress` sayacıdır (UTC gün; kırık seri 0). `goldToday` =
 *       streakGold (10 + 2/gün, tavan 60) — bugün oynanınca alınacak tutar. `claimedToday` · `claimDay`
 *       (sunucunun UTC günü) · `milestones [{day, cosmeticId, badgeId, reachedAt}]` · `next`.
 *     tags: [SK]
 *     responses:
 *       200: { description: Seri kartı }
 *       404: { description: SK_BOOTSTRAP_ENABLED ya da SK_STREAK_ENABLED kapalı }
 */
router.get('/streak', seriDurumuHandler);

/**
 * @openapi
 * /sk/streak/claim:
 *   post:
 *     summary: Günün seri gold'unu al — günde bir, bugün oynadıktan sonra
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { type: object, required: [claimDay], properties: { claimDay: { type: string, example: '2026-09-28' } } }
 *     tags: [SK]
 *     responses:
 *       201: { description: '{gold, claimDay, currentStreak, milestones (bu claim ile inen taşlar), balances}' }
 *       404: { description: Bayrak kapalı }
 *       409: { description: 'ACCOUNT_REQUIRED · CLAIM_DAY_CLOSED · NOT_PLAYED_TODAY · ALREADY_CLAIMED' }
 */
router.post('/streak/claim', validator(seriTalepSchema), seriTalepHandler);

export default router;
