/**
 * `/sk/launch` + `/sk/manip` — kimlik SONRASI uçlar (M3-C · S4-C, 2026-09-28)
 *
 * `sk.kimlikli.route.ts` bu router'ı TEK satırla bağlar; şemsiye kapısı
 * (`SK_BOOTSTRAP_ENABLED`) orada. Burada her modül KENDİ bayrağının
 * arkasındadır (kullanıcı-bazlı, `allowUserIds`); kapalı modül = **404**
 * (`sk.service.ts` gerekçesi). Sözleşme: `M3-MIMARI-NOTU.md` §4.1 sk-piyasa.
 */
import { Router } from 'express';

import { validator } from '../../core/middlewares/validator';
import { skModulKapisi } from '../sk/sk.controller';
import {
  balinaHandler,
  benimDurumumHandler,
  boardHandler,
  defterHandler,
  emirIptalHandler,
  emirSchema,
  emirVerHandler,
  enstrumanlarHandler,
  islemSchema,
  lansmanDetayHandler,
  lansmanFeedHandler,
  lansmanIslemHandler,
  lansmanSchema,
  lansmanYapHandler,
  pozisyonAcHandler,
  pozisyonKapatHandler,
  pozisyonSchema,
  pozisyonlarimHandler,
  seritHandler,
  ucretTalebiHandler,
} from './piyasa.controller';

/** Launchpad: kapalı doğar. */
export const SK_LAUNCH_BAYRAGI = 'SK_LAUNCH_ENABLED';
/** Manipulation defteri/pozisyonları: kapalı doğar. */
export const SK_MANIP_BAYRAGI = 'SK_MANIP_ENABLED';

const router = Router();

router.use('/launch', skModulKapisi(SK_LAUNCH_BAYRAGI));
router.use('/manip', skModulKapisi(SK_MANIP_BAYRAGI));

/**
 * @openapi
 * /sk/launch/feed:
 *   get:
 *     summary: Son 90 dakikanın gerçek oyuncu lansmanları + kendi lansmanların (kimse yoksa boş liste)
 *     tags: [SK]
 *     responses:
 *       200: { description: "{ windowMs, launches:[{ id, ticker, name, glyph, mine, status, launchedAt, lastTradeAt, priceUsd, marketCapUsd, graduation, change5m, holders, volumeUsd, antiSniper, vestPct, trades }] }" }
 *       404: { description: SK_LAUNCH_ENABLED ya da şemsiye kapalı }
 *       409: { description: ACCOUNT_REQUIRED }
 */
router.get('/launch/feed', lansmanFeedHandler);

/**
 * @openapi
 * /sk/launch:
 *   post:
 *     summary: Sanal token çıkar — ücret 20 gold, isteğe bağlı dev alımı sanal $ (100 P1X = 1 $)
 *     description: >
 *       Jupiter Studio bonding-curve matematiği, sanal $ ile; kalabalık yok. Ticker A–Z/0–9 2–8 karakter,
 *       gerçek ve oyun tokenlarının ticker'ları alınmış. Dev alımı eğriye ilk işlem olarak yazılır (seq 0).
 *     tags: [SK]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [name, ticker]
 *             properties:
 *               name: { type: string, maxLength: 24 }
 *               ticker: { type: string, example: HASH }
 *               devBuy: { type: number, enum: [0, 250, 1000, 5000] }
 *               antiSniper: { type: boolean }
 *               vestPct: { type: number, enum: [0, 10, 20, 50, 80] }
 *     responses:
 *       201: { description: "Lansman detayı (GET /sk/launch/{id} gövdesi)" }
 *       400: { description: TICKER_INVALID · alan geçersiz }
 *       404: { description: Bayrak kapalı }
 *       409: { description: TICKER_TAKEN · NO_GOLD · NO_FUNDS · ACCOUNT_REQUIRED }
 */
router.post('/launch', validator(lansmanSchema), lansmanYapHandler);

/**
 * @openapi
 * /sk/launch/{id}:
 *   get:
 *     summary: Lansman detayı — eğri, mumlar, gerçek işlem şeridi (ad yok), çantan, kurucu ücretlerin, replay sayacı
 *     tags: [SK]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string } }
 *     responses:
 *       200: { description: "{ …kart, creatorIsYou, curve:{priceUsd, marketCapUsd, raisedUsd, graduationUsd, graduation, graduated, feeBpsNow, supply}, candles[], tape[], rug:{ruggedAt, drop}, graduatedAt, expiredAt, bag|null, creatorFees|null, replay:{dbTrades, streamLength} }" }
 *       404: { description: LAUNCH_NOT_FOUND · bayrak kapalı }
 */
router.get('/launch/:id', lansmanDetayHandler);

/**
 * @openapi
 * /sk/launch/{id}/trade:
 *   post:
 *     summary: Eğriden al/sat — alım sanal $, satış token adedi; dev=true lansman çantasından satar
 *     description: >
 *       Ücret %1 (anti-sniper dakikasında daha çok), yarısı kurucuya birikir. Kurucunun satışı fiyatı en az
 *       beşte bir düşürdüyse işlem RUG etiketi alır ve lansman RUGGED olur (gerçek olay; kimse senin yerine satmaz).
 *       6 saat işlemsiz lansman EXPIRED: alım 409, satış açık.
 *     tags: [SK]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string } }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [side, amount]
 *             properties:
 *               side: { type: string, enum: [buy, sell] }
 *               amount: { type: number }
 *               dev: { type: boolean }
 *     responses:
 *       201: { description: "{ tradeId, seq, side, kind, tokens, quoteUsd, feeUsd, priceBefore, priceAfter, rug, status }" }
 *       400: { description: side/amount geçersiz }
 *       404: { description: LAUNCH_NOT_FOUND · bayrak kapalı }
 *       409: { description: NO_FUNDS · NO_TOKENS · LAUNCH_EXPIRED · ACCOUNT_REQUIRED }
 */
router.post('/launch/:id/trade', validator(islemSchema), lansmanIslemHandler);

/**
 * @openapi
 * /sk/launch/{id}/claim-fees:
 *   post:
 *     summary: Kurucu ücretlerini sanal $ bakiyesine al — lansman başına günde bir
 *     tags: [SK]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string } }
 *     responses:
 *       200: { description: "{ claimId, amountUsd, day, claimedAt }" }
 *       403: { description: NOT_CREATOR }
 *       404: { description: LAUNCH_NOT_FOUND · bayrak kapalı }
 *       409: { description: NOTHING_TO_CLAIM · ALREADY_CLAIMED_TODAY }
 */
router.post('/launch/:id/claim-fees', ucretTalebiHandler);

/**
 * @openapi
 * /sk/manip/instruments:
 *   get:
 *     summary: Gerçek enstrümanlar = ACTIVE/GRADUATED/RUGGED lansmanlar (kimse token çıkarmadıysa boş liste)
 *     tags: [SK]
 *     responses:
 *       200: { description: "{ instruments:[{ id, ticker, name, glyph, status, priceUsd, marketCapUsd, change1h, volumeUsd, openOrders, bestBid, bestAsk, emptyBook, myOpenOrders, myPosition }] }" }
 *       404: { description: SK_MANIP_ENABLED ya da şemsiye kapalı }
 */
router.get('/manip/instruments', enstrumanlarHandler);

/**
 * @openapi
 * /sk/manip/board:
 *   get:
 *     summary: Günün gerçekleşen kâr/zarar tablosu (UTC gün; kapanan pozisyon, satış, kurucu ücreti)
 *     tags: [SK]
 *     responses:
 *       200: { description: "{ day, rows:[{rank, username, pnlUsd, trades}], me|null }" }
 */
router.get('/manip/board', boardHandler);

/**
 * @openapi
 * /sk/manip/positions:
 *   get:
 *     summary: Kendi pozisyonların (açık + kapanmış), en yeni başta
 *     tags: [SK]
 *     responses:
 *       200: { description: "{ positions:[PozisyonDto] }" }
 */
router.get('/manip/positions', pozisyonlarimHandler);

/**
 * @openapi
 * /sk/manip/{inst}/book:
 *   get:
 *     summary: Gerçek limit emir defteri — derinlik yoksa bids/asks boş (kademe uydurulmaz)
 *     tags: [SK]
 *     parameters:
 *       - { in: path, name: inst, required: true, schema: { type: string } }
 *     responses:
 *       200: { description: "{ instrument, ticker, bids:[{price,size,orders}], asks:[…], curvePriceUsd, bestBid, bestAsk, spread, empty, openOrders }" }
 *       404: { description: INSTRUMENT_NOT_FOUND · bayrak kapalı }
 */
router.get('/manip/:inst/book', defterHandler);

/**
 * @openapi
 * /sk/manip/{inst}/order:
 *   post:
 *     summary: Limit emir — BUY price×size sanal $ rezerve eder, SELL tokenı çantadan ayırır; eşleşme maker fiyatından
 *     tags: [SK]
 *     parameters:
 *       - { in: path, name: inst, required: true, schema: { type: string } }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [side, price, size]
 *             properties:
 *               side: { type: string, enum: [BUY, SELL] }
 *               price: { type: number }
 *               size: { type: number }
 *     responses:
 *       201: { description: "{ order:{id, instrument, side, price, size, filled, remaining, status, reservedUsd, createdAt}, fills:[{fillId, price, qty, quoteUsd, makerOrderId}] }" }
 *       400: { description: alan geçersiz }
 *       404: { description: INSTRUMENT_NOT_FOUND · bayrak kapalı }
 *       409: { description: NO_FUNDS · NO_TOKENS · LAUNCH_EXPIRED }
 */
router.post('/manip/:inst/order', validator(emirSchema), emirVerHandler);

/**
 * @openapi
 * /sk/manip/order/{id}:
 *   delete:
 *     summary: Açık emri iptal et — kalan rezerv/token geri
 *     tags: [SK]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string } }
 *     responses:
 *       200: { description: EmirDto (CANCELLED) }
 *       404: { description: ORDER_NOT_FOUND }
 *       409: { description: ORDER_NOT_OPEN }
 */
router.delete('/manip/order/:id', emirIptalHandler);

/**
 * @openapi
 * /sk/manip/{inst}/position:
 *   post:
 *     summary: Pozisyon aç — long, 1,0× (klavye M2), teminat sanal $ + 1 gold; teminat eğriden gerçek alım
 *     description: >
 *       Short ödünç token gerektirir, oyunda henüz yok → 409 SHORT_NOT_AVAILABLE (kapsam sınırı ⓘ'de yazılı).
 *       Likidasyon: eğri fiyatı liq'i geçerse zorunlu kapanış (teminatın %90 kaybı).
 *     tags: [SK]
 *     parameters:
 *       - { in: path, name: inst, required: true, schema: { type: string } }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [side, margin]
 *             properties:
 *               side: { type: string, enum: [long, short] }
 *               margin: { type: number, enum: [100, 500, 1000, 5000] }
 *     responses:
 *       201: { description: "PozisyonDto { id, instrument, side, marginUsd, leverage, qty, entry, liq, gold, status, openedAt, closedAt, closePrice, pnlUsd, markPrice, unrealizedUsd, keyboard, closeReason } — kaldıraç kuşanılmış klavyeden (KARAR 75 b; klavye yoksa 1,0×), keyboard = terminalin KlavyeOzeti (eski satırda null), closeReason manual · liquidation · trial-ended · legend-lost" }
 *       404: { description: INSTRUMENT_NOT_FOUND · bayrak kapalı }
 *       409: { description: SHORT_NOT_AVAILABLE · POSITION_OPEN · NO_GOLD · NO_FUNDS · LAUNCH_EXPIRED · KEYBOARD_CHANGED }
 */
router.post('/manip/:inst/position', validator(pozisyonSchema), pozisyonAcHandler);

/**
 * @openapi
 * /sk/manip/position/{id}/close:
 *   post:
 *     summary: Pozisyonu kapat — eğriye satış, kâr/zarar gerçekleşir
 *     tags: [SK]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string } }
 *     responses:
 *       200: { description: PozisyonDto (CLOSED) }
 *       404: { description: POSITION_NOT_FOUND }
 *       409: { description: POSITION_NOT_OPEN }
 */
router.post('/manip/position/:id/close', pozisyonKapatHandler);

/**
 * @openapi
 * /sk/manip/{inst}/tape:
 *   get:
 *     summary: Gerçek işlem şeridi, en yeni başta, ad yok (mine yalnız kendi satırın)
 *     tags: [SK]
 *     parameters:
 *       - { in: path, name: inst, required: true, schema: { type: string } }
 *       - { in: query, name: limit, schema: { type: integer, default: 60 } }
 *     responses:
 *       200: { description: "{ instrument, rows:[{at, side, kind, price, tokens, quoteUsd, venue, mine}] }" }
 */
router.get('/manip/:inst/tape', seritHandler);

/**
 * @openapi
 * /sk/manip/{inst}/whales:
 *   get:
 *     summary: Son 30 dakikanın en büyük 5 gerçek işlemi (anonim); yoksa boş
 *     tags: [SK]
 *     parameters:
 *       - { in: path, name: inst, required: true, schema: { type: string } }
 *     responses:
 *       200: { description: "{ instrument, windowMs, whales:[{at, kind, sizeUsd, priceBefore, priceAfter, movePct}] }" }
 */
router.get('/manip/:inst/whales', balinaHandler);

/**
 * @openapi
 * /sk/manip/{inst}/me:
 *   get:
 *     summary: Bu enstrümandaki kendi durumun — çanta, açık emirler, açık pozisyon, mark
 *     tags: [SK]
 *     parameters:
 *       - { in: path, name: inst, required: true, schema: { type: string } }
 *     responses:
 *       200: { description: "{ instrument, bag|null, openOrders:[EmirDto], position|null, markPrice }" }
 */
router.get('/manip/:inst/me', benimDurumumHandler);

export default router;
