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
import { SK_DENEME_BAYRAGI } from './deneme.service';
import { replayHandler, replaySchema, seriDurumuHandler, seriTalepHandler, seriTalepSchema, yolHandler } from './ilerleme.controller';

export const SK_SERI_BAYRAGI = 'SK_STREAK_ENABLED';
export { SK_DENEME_BAYRAGI } from './deneme.service';
export const SK_REHBER_BAYRAGI = 'SK_GUIDE_ENABLED';

const router = Router();

router.use('/streak', skModulKapisi(SK_SERI_BAYRAGI));
router.use('/trial', skModulKapisi(SK_DENEME_BAYRAGI));
router.use('/path', skModulKapisi(SK_REHBER_BAYRAGI));

/**
 * @openapi
 * /sk/streak:
 *   get:
 *     summary: SK günlük seri kartı — tek sayaç (CH currentStreak), günün gold'u, 7/30/100 taşları
 *     description: >
 *       `currentStreak` CH'nin `UserMissionProgress` sayacıdır (UTC gün; kırık seri 0). `goldToday` =
 *       streakGold (10 + 2/gün, tavan 60) — bugün oynanınca alınacak tutar. `claimedToday` · `claimDay`
 *       (sunucunun UTC günü) · `milestones [{day, cosmeticId, badgeId, reachedAt}]` · `next`.
 *       `days [{day, kept}]` (sk-streak-gunler): son 28 UTC günü eskiden yeniye, sonuncusu `claimDay`;
 *       `kept` true = sayılan gün (gün defteri ya da canlı sayaç penceresi) · false = defter kapsıyordu,
 *       oynanmadı · null = ölçülemedi (defter o gün yoktu; istemci "—"). `daysSince` = defterin ilk günü.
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

/**
 * @openapi
 * /sk/trial/replay:
 *   post:
 *     summary: Rehberden deneme klavyesi — günde bir kez, 5 dakika, kuşanılı
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { type: object, required: [tier], properties: { tier: { type: string, enum: [paragon, ancient, legendary] } } }
 *     tags: [SK]
 *     responses:
 *       201: { description: '{keyboard: SkKeyboardDTO (trialEndsAt = şimdi + 5 dk), replayDay}' }
 *       400: { description: UNKNOWN_TIER }
 *       404: { description: SK_TRIAL_ENABLED kapalı }
 *       409: { description: 'ACCOUNT_REQUIRED · TRIAL_NOT_STARTED · TRIAL_BUSY (deneme klavyesi hâlâ elde) · REPLAY_USED' }
 */
router.post('/trial/replay', validator(replaySchema), replayHandler);

/**
 * @openapi
 * /sk/path:
 *   get:
 *     summary: Tek rehber — ilk adımlar (en çok 3, tek "sıradaki"), tutorials, trial durumu
 *     description: >
 *       `steps` = TRIAL_PATH × MODULE_BUILT × bu sunucudaki modül bayrağı, bitmemişlerden ilk üçü
 *       (`current` yalnız ilki); `progress {done, total}` (GUIDE n/N). `trial` (SK_TRIAL_ENABLED açıksa;
 *       başlamadıysa null): `{startedAt, endsAt, remainingMs, ending, ended, unlocked, next, keyboards,
 *       replay {allowedToday, tier, tiers}}` — sunucu saati. `tutorials [{id}]` (iOS TutorialHub kimlikleri).
 *       `all` (sk-streak-gunler): görünür TÜM adımlar sırayla, `done` gerçek, `current` pencerenin ilki
 *       (`all.length === progress.total`; `steps` penceresi aynen). `week [{day, id, title, done}]`:
 *       ilk hafta, `done` görev sayaçlarından; sayacı olmayan sistem (Ranked) `null`.
 *       Accept-Language tr → TR metin.
 *     tags: [SK]
 *     responses:
 *       200: { description: Rehber }
 *       404: { description: SK_GUIDE_ENABLED kapalı }
 */
router.get('/path', yolHandler);

export default router;
