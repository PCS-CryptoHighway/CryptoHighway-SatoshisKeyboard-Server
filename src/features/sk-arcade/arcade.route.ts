/**
 * `/sk/arcade/*` — M3 · S4-A (2026-09-28). `sk.kimlikli.route.ts`'ye tek
 * mount satırıyla, `SK_ARCADE_ENABLED` kapısının arkasına bağlanır
 * (kapalıyken 404). Eski `/sk/onboarding/arcade/*` uçları orada TAKMA AD
 * olarak durur; aynı handler'lar.
 */
import { Router } from 'express';

import { validator } from '../../core/middlewares/validator';
import {
  arcadeBoardHandler,
  arcadeDurumHandler,
  arcadeGirisHandler,
  arcadeGirislerimHandler,
  arcadeHavuzGirisSchema,
  arcadeHavuzlarHandler,
  arcadeSonuclarHandler,
  arcadeTurHandler,
} from './arcade.controller';

const router = Router();

/**
 * @openapi
 * /sk/arcade/pools:
 *   get:
 *     summary: Yayındaki arcade havuzları (yalnız ilan edilen coinler, 12), her biri çağrılan turuyla
 *     description: >
 *       Piyasaya göre gruplu, BTC-1m ilk. live = o piyasanın taze tiki var. Yalnız ilan
 *       edilen coinler (BTC · ETH · SOL · JUP · PAXG) listelenir; SIM, hisse/şirket ve
 *       KEYS · H2O piyasaları listelenmez (kapsam). Havuz yalnız gerçek girişlerden.
 *     tags: [SK]
 *     responses:
 *       200: { description: "{ pools:[{ id, market, name, symbol, source, roundMs, stock, live, round:{id,openAt,lockAt,closeAt}, pools:{up,down}, entries, myEntryId }], entryGold, stakes, defaultStake, callLeadMs }" }
 *       404: { description: SK_ARCADE_ENABLED kapalı }
 *       409: { description: ACCOUNT_REQUIRED }
 */
router.get('/pools', arcadeHavuzlarHandler);

/**
 * @openapi
 * /sk/arcade/round:
 *   get:
 *     summary: Bir havuzun çağrılan turu (pool verilmezse BTC-1m)
 *     tags: [SK]
 *     parameters:
 *       - { in: query, name: pool, required: false, schema: { type: string, example: SOL-5m } }
 *     responses:
 *       200: { description: "{ id, poolId, market, openAt, lockAt, closeAt, roundMs, callLeadMs, entryGold, stakes, defaultStake, pools:{up,down}, entries, live, myEntryId }" }
 *       404: { description: POOL_NOT_FOUND · bayrak kapalı }
 *       409: { description: ACCOUNT_REQUIRED }
 */
router.get('/round', arcadeTurHandler);

/**
 * @openapi
 * /sk/arcade/entry:
 *   post:
 *     summary: Tura gir — stake sanal $ (100 P1X = 1 $) + entryGold gold, tek transaction
 *     description: >
 *       roundId (ekranda görülen tur) ya da poolId (havuzun şu an çağrılan turu); en az biri.
 *       Kilitte ve kapanışta fiyat o piyasanın canlı tikinden; taze tik yoksa giriş
 *       alınmaz (PRICE_OFFLINE). Turda oyuncu başına tek giriş.
 *     tags: [SK]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [side, stake]
 *             properties:
 *               roundId: { type: string, example: BTC-1m-1790460000000 }
 *               poolId: { type: string, example: BTC-1m }
 *               side: { type: string, enum: [up, down] }
 *               stake: { type: number, enum: [10, 50, 100, 500] }
 *     responses:
 *       201: { description: "{ id, round, poolId, side, stake, lockAt, closeAt }" }
 *       400: { description: side/stake geçersiz · roundId/poolId yok }
 *       404: { description: POOL_NOT_FOUND · bayrak kapalı }
 *       409: { description: ROUND_LOCKED · ALREADY_IN · NO_GOLD · NO_FUNDS · PRICE_OFFLINE · ACCOUNT_REQUIRED }
 */
router.post('/entry', validator(arcadeHavuzGirisSchema), arcadeGirisHandler);

/**
 * @openapi
 * /sk/arcade/entries:
 *   get:
 *     summary: Kendi girişlerin, yeni → eski (keyset)
 *     tags: [SK]
 *     parameters:
 *       - { in: query, name: cursor, required: false, schema: { type: string } }
 *       - { in: query, name: limit, required: false, schema: { type: integer, default: 20, maximum: 50 } }
 *     responses:
 *       200: { description: "{ entries:[{ id, roundId, poolId, market, side, stake, status, lockAt, closeAt, outcome, payout, profit, jackpot, createdAt }], nextCursor, winsInARow }" }
 *       404: { description: Bayrak kapalı }
 */
router.get('/entries', arcadeGirislerimHandler);

/**
 * @openapi
 * /sk/arcade/entry/{id}:
 *   get:
 *     summary: Girişin canlı hâli — kilit ve kapanış vadesi gelmişse sunucu işler ve sonucu döner
 *     tags: [SK]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string } }
 *     responses:
 *       200: { description: "{ status: OPEN|LOCKED|SETTLED|VOID, poolId, market, side, stake, lockAt, closeAt, remainingMs, live, multiple?, lockPrice?, price?, finalPools?, outcome?, winningSide?, payout?, profit?, jackpot?, closePrice?, refundedGold?, streakDays? } — VOID: fiyat ölçülemedi, stake + gold iade; refund + winningSide dolu: tek taraflı tur, stake iade, gold kalır (D1)" }
 *       404: { description: ENTRY_NOT_FOUND · bayrak kapalı }
 */
router.get('/entry/:id', arcadeDurumHandler);

/**
 * @openapi
 * /sk/arcade/results:
 *   get:
 *     summary: Havuzun son gerçek turları (uzlaşmış ya da VOID) ve gerçek seri
 *     tags: [SK]
 *     parameters:
 *       - { in: query, name: pool, required: true, schema: { type: string, example: BTC-1m } }
 *       - { in: query, name: limit, required: false, schema: { type: integer, default: 20, maximum: 100 } }
 *     responses:
 *       200: { description: "{ poolId, results:[{ roundId, lockAt, closeAt, lockPrice, closePrice, result: up|down|flat|void, pools:{up,down}, entries }], streak:{side,count}|null } — girişsiz tur satır bırakmaz; sonuç uydurulmaz" }
 *       400: { description: pool yok }
 *       404: { description: POOL_NOT_FOUND · bayrak kapalı }
 */
router.get('/results', arcadeSonuclarHandler);

/**
 * @openapi
 * /sk/arcade/board:
 *   get:
 *     summary: Bugünün Arcade kârı, sıralı (UTC günü; yalnız gerçek uzlaşmış girişler)
 *     description: Yalnız hesaplanır, yazılmaz. `reward` (#272) o sıranın kesim ödülüdür — `/sk/boards?lane=arcade` ile aynı kaynak (`kulvarOnizleme`); kesim bayrağı kapalıysa ya da arcade kulvarı açık değilse `null`.
 *     tags: [SK]
 *     parameters:
 *       - { in: query, name: window, required: false, schema: { type: string, enum: [today], default: today } }
 *     responses:
 *       200: { description: "{ window, windowStart, rows:[{ rank, userId, handle, profit, rounds, you, reward: { key, h2o, gold } | null }], me, players }" }
 *       400: { description: window geçersiz }
 *       404: { description: Bayrak kapalı }
 */
router.get('/board', arcadeBoardHandler);

export default router;
