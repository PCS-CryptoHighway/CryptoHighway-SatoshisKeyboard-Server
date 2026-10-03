/**
 * `/sk/arena/*` — M4 · S5-c (2026-09-29). `sk.kimlikli.route.ts`'ye tek
 * mount satırıyla, `SK_ARENA_ENABLED` kapısının arkasına (kapalıyken 404).
 * Sözleşme: `Server/DURUM.md` › S5-c. Kare gizli veri taşımaz; her uç
 * kimlikli okuma.
 */
import { Router } from 'express';

import { validator } from '../../core/middlewares/validator';
import {
  boardHandler,
  duelloHandler,
  kimlikSchema,
  kuyrugaGirHandler,
  kuyrukDurumuHandler,
  kuyrukSchema,
  kuyruktanCikHandler,
  ligHandler,
  meHandler,
  pesEtHandler,
  rovansHandler,
  royaleAyrilHandler,
  royaleDurumuHandler,
  royaleHandler,
  royaleKatilHandler,
} from './arena.controller';

export const SK_ARENA_BAYRAGI = 'SK_ARENA_ENABLED';

const router = Router();

/**
 * @openapi
 * /sk/arena/me:
 *   get:
 *     summary: Arena özeti — ELO/lig, kuyruk durumu, canlı düello/royale, son maçlar
 *     tags: [SK]
 *     responses:
 *       200: { description: "{ rating:{elo, league:{id,name,from}, wins, losses, draws}, queue, duelId, royaleId, durations, history:{duels, royales:[{…, cosmetic:{id,name,kind,rarity,serial,season}|null, cosmeticMinted}]}, serverTime } — S5-c': bekleyen kürsü kozmetiği bu okumada geriye dönük basılır" }
 *       404: { description: SK_ARENA_ENABLED kapalı }
 *       409: { description: ACCOUNT_REQUIRED }
 */
router.get('/me', meHandler);

/**
 * @openapi
 * /sk/arena/queue:
 *   get:
 *     summary: Kuyruk durumu — gerçek bekleme, gerçek pencere, aynı süreyi bekleyen gerçek oyuncu sayısı
 *     tags: [SK]
 *     responses:
 *       200: { description: "{ inQueue, durationS, elo, waitedSeconds, windowElo, expiresAt, queued, market, marketChoice, rotationMarket, markets } — market = etkin piyasa (seçim ya da rotasyon); queued = aynı süre + aynı etkin piyasayı bekleyen gerçek oyuncu" }
 *   post:
 *     summary: Düello kuyruğuna gir (60/180/300 s) — bankrol 1.000 $ ve batarya eşleşme ANINDA düşer
 *     description: >
 *       Bot yok. Canlı fiyat yoksa 409 MARKET_OFFLINE (kör kuyruk yok). Süren maç varsa
 *       409 ARENA_BUSY. Para/batarya önden sınanır (402 NO_FUNDS · 409 NO_BATTERY).
 *       10 dk içinde eşleşme olmazsa sıra kendiliğinden düşer (sk:arena ended, queue-<süre>).
 *     tags: [SK]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { type: object, required: [durationS], properties: { durationS: { type: integer, enum: [60, 180, 300] }, market: { type: string, nullable: true, enum: [BTC, ETH, SOL], description: "S5-c' — seçilmezse sunucu rotasyonu" } } }
 *     responses:
 *       201: { description: kuyruk durumu }
 *       400: { description: geçersiz market (şema) }
 *       402: { description: NO_FUNDS }
 *       409: { description: ARENA_BUSY · MARKET_OFFLINE · NO_BATTERY (kuşanılmış klavyenin bataryası) · ACCOUNT_REQUIRED }
 *       422: { description: DURATION_INVALID · MARKET_INVALID }
 *   delete:
 *     summary: Kuyruktan çık (para alınmadı, iade yok)
 *     tags: [SK]
 *     responses:
 *       200: { description: "{ removed }" }
 */
router.get('/queue', kuyrukDurumuHandler);
router.post('/queue', validator(kuyrukSchema), kuyrugaGirHandler);
router.delete('/queue', kuyruktanCikHandler);

/**
 * @openapi
 * /sk/arena/duel/{id}:
 *   get:
 *     summary: Düello görünümü — iki equity, yüzde PnL, kendi pozisyonun, sonuç
 *     description: >
 *       Pozisyon açmak/kapatmak terminal uçlarıdır (`POST /sk/terminal/positions` + matchId).
 *       Rakibin pozisyonu görünmez (yalnız equity/PnL ve açık pozisyonu var mı).
 *     tags: [SK]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: string } }]
 *     responses:
 *       200: { description: "{ id, status, market, durationS, bankrollUsd, startedAt, endsAt, remainingMs, live, you:{userId, handle, elo, equityUsd, pnlPct, cashUsd, position, keyboard:{tier, plus, leverage, batteryGold}}, them:{userId, handle, elo, equityUsd, pnlPct, hasPosition, keyboard}, result:{outcome, forfeit, forfeitedByYou, eloDelta, gold, points}|null, voidReason } — keyboard = maç başındaki kuşanılmış klavye (yoksa tier/plus null, 1.0x)" }
 *       404: { description: DUEL_NOT_FOUND (başkasının maçı da 404) }
 */
router.get('/duel/:id', validator(kimlikSchema), duelloHandler);

/**
 * @openapi
 * /sk/arena/duel/{id}/forfeit:
 *   post:
 *     summary: Pes et — kayıp sayılır, gold ve puan 0; kalan nakit yine döner
 *     tags: [SK]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: string } }]
 *     responses:
 *       200: { description: düello görünümü (DONE) }
 *       409: { description: DUEL_OVER · MARKET_OFFLINE (açık pozisyonlar tik ister; maç açık kalır) }
 */
router.post('/duel/:id/forfeit', validator(kimlikSchema), pesEtHandler);

/**
 * @openapi
 * /sk/arena/duel/{id}/rematch:
 *   post:
 *     summary: REMATCH — biten düellonun piyasası ve süresiyle yeniden kuyruk (rakip yine gerçek kuyruktan)
 *     tags: [SK]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: string } }]
 *     responses:
 *       201: { description: kuyruk durumu }
 *       404: { description: DUEL_NOT_FOUND }
 *       409: { description: DUEL_LIVE · ARENA_BUSY · MARKET_OFFLINE · NO_BATTERY }
 */
router.post('/duel/:id/rematch', validator(kimlikSchema), rovansHandler);

/**
 * @openapi
 * /sk/arena/league:
 *   get:
 *     summary: LEAGUE · AROUND YOU — ELO'na en yakın GERÇEK dereceli oyuncular (bot yok; yoksa boş)
 *     tags: [SK]
 *     responses:
 *       200: { description: "{ you:{elo, league:{id,name}, rated}, rows:[{userId, handle, elo, league:{id,name}, you}] } — en çok 6 komşu + sen; komşu yoksa rows []" }
 */
router.get('/league', ligHandler);

/**
 * @openapi
 * /sk/arena/royale:
 *   get:
 *     summary: Sonraki royale — saat hizalı slot, gerçek koltuk sayısı, gerçek geri sayım
 *     tags: [SK]
 *     responses:
 *       200: { description: "{ next:{id, slotAt, lobbyOpenAt, startsInMs, market, live, seatCount, seatsMax, seated}, current, bankrollUsd, eliminationMs }" }
 */
router.get('/royale', royaleDurumuHandler);

/**
 * @openapi
 * /sk/arena/royale/join:
 *   post:
 *     summary: Sonraki royale'de koltuk al — bankrol 1.000 $ + batarya, tek transaction
 *     description: Başlangıçta 2'den az gerçek koltuk varsa maç iptal, herkese iade (bot yok). Kaldıraç ve batarya kuşanılmış klavyeden (düelloyla aynı kural, SK_TERMINAL_KLAVYE_ENABLED kapalıyken 1,0× / 1 gold); koltukta donar, iade ödenen bataryayı verir.
 *     tags: [SK]
 *     responses:
 *       201: { description: royale görünümü }
 *       402: { description: NO_FUNDS }
 *       409: { description: ARENA_BUSY · MARKET_OFFLINE · NO_BATTERY · ROYALE_FULL · ROYALE_STARTED · ALREADY_SEATED }
 */
router.post('/royale/join', royaleKatilHandler);

/**
 * @openapi
 * /sk/arena/royale/leave:
 *   post:
 *     summary: Başlamadan koltuktan kalk — bankrol ve batarya iade
 *     tags: [SK]
 *     responses:
 *       200: { description: "{ removed, refunded }" }
 *       409: { description: ROYALE_STARTED — başladıysa elenene dek oyundasın }
 */
router.post('/royale/leave', royaleAyrilHandler);

/**
 * @openapi
 * /sk/arena/royale/{id}:
 *   get:
 *     summary: Royale görünümü — sıralı koltuklar, nextOutAt, kendi koltuğun ve pozisyonun
 *     tags: [SK]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: string } }]
 *     responses:
 *       200: { description: "{ id, status, market, slotAt, lobbyOpenAt, startsInMs, nextOutAt, nextOutInMs, eliminationMs, bankrollUsd, live, seatCount, seatsMax, standing, seats:[{userId, handle, you, joinedAt, equityUsd, pnlPct, out, outAt, place, gold, points, cosmeticRarity, hasPosition, keyboard:{tier, plus, leverage, batteryGold}}], you:{…, keyboard, position} }" }
 *       404: { description: ROYALE_NOT_FOUND }
 */
router.get('/royale/:id', validator(kimlikSchema), royaleHandler);

/**
 * @openapi
 * /sk/arena/board:
 *   get:
 *     summary: Bugünün arena puanları (00:00 UTC) — yalnız gerçek, bitmiş maçlar; boşsa boş
 *     tags: [SK]
 *     responses:
 *       200: { description: "{ windowStart, rows:[{rank, userId, handle, tier, plus, you, points, matches}], you, total } — tier/plus = satır sahibinin kuşanılmış klavyesi (yoksa null)" }
 */
router.get('/board', boardHandler);

export default router;
