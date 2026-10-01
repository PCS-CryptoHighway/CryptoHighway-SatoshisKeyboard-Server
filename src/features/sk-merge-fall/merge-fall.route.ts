/**
 * `/sk/merge-fall/*` — M4 · S5-b (2026-09-29). `sk.kimlikli.route.ts`'ye tek
 * mount satırıyla, `SK_MERGE_FALL_ENABLED` kapısının arkasına bağlanır
 * (kapalı doğar; kapalıyken 404 — `sk.config` › `MODULE_FLAG.mergeFall`).
 */
import { Router } from 'express';

import { validator } from '../../core/middlewares/validator';
import {
  mergeFallBaslaHandler,
  mergeFallBitirHandler,
  mergeFallBitirSchema,
  mergeFallKurulHandler,
  mergeFallOyunlarHandler,
} from './merge-fall.controller';

export const SK_MERGE_FALL_BAYRAGI = 'SK_MERGE_FALL_ENABLED';

const router = Router();

/**
 * @openapi
 * /sk/merge-fall/start:
 *   post:
 *     summary: Yeni oyun — sunucu tohumu (32 bit); kapağın kademesi spawnTier(seed, i)
 *     description: >
 *       Taze BTC tiki (≤ 5 sn) yoksa oyun başlamaz (MARKET_OFFLINE; sessiz sabit hız yok).
 *       Açık oyun varsa VOID (ABANDONED) olur ve kimliği abandoned'da döner.
 *       volSamples: sunucunun oyun öncesi 60 sn için sakladığı BTC örnekleri (volSamplesJson'daki
 *       dizinin aynısı; yeni hesap yok) — istemci düşüş hızını ilk dakikada bununla ısıtır, finish'teki
 *       süre sınırı da aynı örnekleri okur.
 *     tags: [SK]
 *     responses:
 *       201:
 *         description: "{ id, seed, startedAt, cols, rows, market, price:{price,at}, abandoned, volSamples }"
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 volSamples:
 *                   type: array
 *                   description: Oyun öncesi 60 sn, saniyede bir, eskiden yeniye; tik yoksa boş dizi
 *                   items:
 *                     type: object
 *                     properties:
 *                       t: { type: number, description: Tik anı (epoch ms) }
 *                       price: { type: number, description: BTC fiyatı ($) }
 *       404: { description: SK_MERGE_FALL_ENABLED kapalı }
 *       409: { description: MARKET_OFFLINE · ACCOUNT_REQUIRED }
 */
router.post('/start', mergeFallBaslaHandler);

/**
 * @openapi
 * /sk/merge-fall/{id}/finish:
 *   post:
 *     summary: Hamle defteri → sunucu tahtayı yeniden kurar; skor/zincir/gold/drop sunucunun
 *     description: >
 *       Defter kuralı bozarsa (sıra, sütun dışı, taşmadan sonra hamle) ya da oyun sunucunun
 *       kendi BTC örnekleriyle ölçülen en yavaş düşüşten uzun sürdüyse oyun VOID, ödül yok.
 *       Tekrar çağrı kayıtlı sonucu döner. Drop'lar gerçek ve bitişte SK_COSMETIC olarak basılır (drops[].cosmetic, dropsMinted); dropsGrant yalnız basım bekliyorsa dolu. DONE bitiş tek Daily Streak'i ilerletir.
 *     tags: [SK]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string } }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [moves]
 *             properties:
 *               moves: { type: array, items: { type: object, required: [i, col], properties: { i: { type: integer }, col: { type: integer } } } }
 *     responses:
 *       200: { description: "{ id, status: DONE|VOID, seed, startedAt, finishedAt, voidReason, score, merges, chainMax, tierMax, pals, keycaps, overflow, gold, drops:[{index,tier,rarity,pickBps,cosmetic:{id,name,kind,rarity,serial,season}}], dropsGrant, dropsMinted, speed:{volPctMax,fallMsMin,fallMsMax,offlineMs,samples} }" }
 *       400: { description: moves biçimi geçersiz ya da boş }
 *       404: { description: GAME_NOT_FOUND · bayrak kapalı }
 */
router.post('/:id/finish', validator(mergeFallBitirSchema), mergeFallBitirHandler);

/**
 * @openapi
 * /sk/merge-fall/games:
 *   get:
 *     summary: Kendi son oyunların (yeni → eski, en çok 50) — basılmamış eski drop'lar bu okumada geriye dönük basılır
 *     tags: [SK]
 *     responses:
 *       200: { description: "{ games:[{ id, status, startedAt, finishedAt, score, chainMax, tierMax, gold, dropTier, voidReason }] }" }
 */
router.get('/games', mergeFallOyunlarHandler);

/**
 * @openapi
 * /sk/merge-fall/board:
 *   get:
 *     summary: Bugünün (UTC) en iyi skorları — yalnız gerçek DONE oyunlar, bot yok
 *     tags: [SK]
 *     responses:
 *       200: { description: "{ rows:[{ rank, userId, handle, tier, plus, score, games, you }], you, total, dayStart } — tier/plus = satır sahibinin kuşanılmış klavyesi (yoksa null)" }
 */
router.get('/board', mergeFallKurulHandler);

export default router;
