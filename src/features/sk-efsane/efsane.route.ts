/**
 * `/sk/legend` · `/sk/council` · `/sk/vote` · `/sk/hall` (M3 · S3-B, 2026-09-28)
 *
 * `sk.kimlikli.route.ts` bu router'ı TEK satırla bağlar (şemsiye kapısı ve
 * kimlik orada). Modül kendi bayrağının (`SK_LEGEND_ENABLED`, kapalı doğar,
 * kullanıcı-bazlı) arkasındadır: kapalıyken dört yol da **404**.
 */
import { Router } from 'express';

import { validator } from '../../core/middlewares/validator';
import { skModulKapisi } from '../sk/sk.controller';
import {
  efsaneHandler,
  hallHandler,
  kalkanHandler,
  konseyHandler,
  koltukHandler,
  oyHandler,
  oySchema,
  oySonucHandler,
  oyVerHandler,
  tahtHandler,
  tahtSchema,
} from './efsane.controller';
import { SK_EFSANE_BAYRAGI } from './efsane.service';

const router = Router();

router.use(['/legend', '/council', '/vote', '/hall'], skModulKapisi(SK_EFSANE_BAYRAGI));

/**
 * @openapi
 * /sk/legend:
 *   get:
 *     summary: Satoshi's Keyboard — bekçi (ya da boş taht), bedel, kalkan kuralı, kalıcı kayıt, devir koşulları
 *     description: >
 *       Bekçi yoksa keeper null (boş taht); bedel 21.000.000 key (0,21 KEYS) ve
 *       kalkan kuralı yine yazılır. record yalnız gerçek devirlerden. claim.block
 *       ilk kırılan koşul; KEYS oyunda yokken NO_KEYS (sources.keys false).
 *     tags: [SK]
 *     responses:
 *       200: { description: "{ keeper, price:{keyUnits,keys}, shield:{maxKeyUnits,source,rule}, nextCutoffAt, record[], claim:{requirements,block,canClaim,haveKeyUnits,needKeyUnits,reason}, sources:{keys,keyboards} }" }
 *       404: { description: SK_BOOTSTRAP_ENABLED ya da SK_LEGEND_ENABLED kapalı }
 *       409: { description: ACCOUNT_REQUIRED }
 */
router.get('/legend', efsaneHandler);

/**
 * @openapi
 * /sk/legend/claim:
 *   post:
 *     summary: Tahtı al — PAL yakılır, 0,21 KEYS ödenir; bekçinin kalkanı yoksa
 *     tags: [SK]
 *     requestBody:
 *       required: false
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               keyboardId: { type: string, description: Yakılacak PAL (verilmezse ilk uygun PAL) }
 *     responses:
 *       201: { description: "{ no, since, paidKeyUnits, palSerial, fromNo }" }
 *       404: { description: Bayrak kapalı }
 *       409: { description: "NO_KEYS · WALLET_REQUIRED · KEEPER_PROTECTED · NOT_PAL_OWNER · ALREADY_KEEPER → details {reason, requirements, protectedUntil, en, tr} (message = details.en = claim.reasonText.en; DERSLER KARAR 85) · ACCOUNT_REQUIRED" }
 */
router.post('/legend/claim', validator(tahtSchema), tahtHandler);

/**
 * @openapi
 * /sk/legend/shield:
 *   post:
 *     summary: Kalkan satın alınamaz — yalnız kesimin Craft ödülünden kesilir (kural ucu)
 *     tags: [SK]
 *     responses:
 *       404: { description: Bayrak kapalı }
 *       409: { description: "SHIELD_FROM_CRAFT_ONLY — { nextCutoffAt }" }
 */
router.post('/legend/shield', kalkanHandler);

/**
 * @openapi
 * /sk/council:
 *   get:
 *     summary: Tasarım konseyi — 21 koltuk, gerçek PAL sahipleri Daily Streak sırasıyla; eksik koltuk boş
 *     tags: [SK]
 *     responses:
 *       200: { description: "{ available, condition, seats[21]:{seat,empty,handle?,streak?,you?}, filled, waitlist[], changes[] }" }
 *       404: { description: Bayrak kapalı }
 */
router.get('/council', konseyHandler);

/**
 * @openapi
 * /sk/council/me:
 *   get:
 *     summary: Oyuncunun koltuk durumu (playerSeat)
 *     tags: [SK]
 *     responses:
 *       200: { description: "{ available, condition, eligible, reason? | rank, seated, streak, gap }" }
 *       404: { description: Bayrak kapalı }
 */
router.get('/council/me', koltukHandler);

/**
 * @openapi
 * /sk/vote:
 *   get:
 *     summary: Bu haftanın oyu (Pazartesi→Pazartesi 00:00 UTC); öneriler yalnız Reader kararıyla yazılmış listeden
 *     tags: [SK]
 *     responses:
 *       200: { description: "{ week, empty, message, advisory, proposals[]:{id,topic,title,body,appliedBy,kararRef,endsAt,options[],myVote}, myWeight }" }
 *       404: { description: Bayrak kapalı }
 *   post:
 *     summary: Oy ver — ağırlık = klavye forge KEYS'i + kilitlenen KEYS (bire bir)
 *     tags: [SK]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [optionId]
 *             properties:
 *               optionId: { type: string }
 *               lockKeyUnits: { type: integer, minimum: 0, description: "Kilitlenecek KEYS (keyUnits; 1 KEYS = 100.000.000)" }
 *     responses:
 *       201: { description: "{ id, proposalId, optionId, weightKeyUnits, lockedKeyUnits, lockedUntil }" }
 *       400: { description: optionId / lockKeyUnits geçersiz }
 *       404: { description: OPTION_NOT_FOUND · bayrak kapalı }
 *       409: { description: VOTE_CLOSED · ALREADY_VOTED · NO_KEYS · NO_WEIGHT · ACCOUNT_REQUIRED }
 */
router.get('/vote', oyHandler);
router.post('/vote', validator(oySchema), oyVerHandler);

/**
 * @openapi
 * /sk/vote/results:
 *   get:
 *     summary: Kapanmış oyların gerçek sonuçları — TAVSİYE (uygulamak karar sahibinin)
 *     tags: [SK]
 *     responses:
 *       200: { description: "{ advisory, results[]:{id,topic,title,weekStart,endsAt,kararRef,appliedBy,voters,totalWeightKeyUnits,tie,winner,options[]} }" }
 *       404: { description: Bayrak kapalı }
 */
router.get('/vote/results', oySonucHandler);

/**
 * @openapi
 * /sk/hall:
 *   get:
 *     summary: Hall of Champions — canlı sezon ve kapanmış sezonların gerçek kulvar birincileri
 *     tags: [SK]
 *     responses:
 *       200: { description: "{ live:{no,from,to,daysLeft}|null, message, lanes, seasons[]:{no,from,to,note,champions[]} }" }
 *       404: { description: Bayrak kapalı }
 */
router.get('/hall', hallHandler);

export default router;
