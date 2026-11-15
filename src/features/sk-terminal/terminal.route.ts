/**
 * SK terminali uçları — `/sk/terminal/*` (M1-D; sözleşme `M1D-MIMARI-NOTU.md` §4.2).
 *
 * Bu yönlendirici `sk.kimlikli.route` içinde `skModulKapisi(SK_TERMINAL_ENABLED)`
 * ARKASINA bağlanır: bayrak kapalıyken yüzey yoktur (404). Gözcü açık
 * pozisyonları bayraktan bağımsız işler (S1-c).
 */
import { Router } from 'express';

import { validator } from '../../core/middlewares/validator';
import {
  acilisHandler,
  akisHandler,
  gizlilikOkuHandler,
  gizlilikYazHandler,
  kopyaHandler,
  imzaAnahtariHandler,
  islemlerHandler,
  kapanisHandler,
  kotasyonHandler,
  kulvarHandler,
  pazarlarHandler,
  pozisyonlarHandler,
  tahtaHandler,
  tetikHandler,
  tokenKartiHandler,
} from './terminal.controller';
import { acilisSchema, gizlilikSchema, islemlerSchema, kapanisSchema, kopyaSchema, kotasyonSchema, tetikSchema } from './terminal.schema';

export const SK_TERMINAL_BAYRAGI = 'SK_TERMINAL_ENABLED';

const router = Router();

/**
 * @openapi
 * /sk/terminal/signing-key:
 *   get:
 *     summary: Kapanan işlem kayıtlarını doğrulamak için açık anahtar (Ed25519)
 *     description: >
 *       publicKey = ham 32 bayt Ed25519 açık anahtar, base64 (iOS CryptoKit
 *       Curve25519.Signing.PublicKey rawRepresentation). keyId = sha256(publicKey)
 *       ilk 16 hex; her ClosedTradeDTO signatureKeyId taşır.
 *     tags: [SK]
 *     responses:
 *       200: { description: "{ keyId, publicKey, alg: \"ed25519\" }" }
 *       404: { description: "SK_TERMINAL_ENABLED kapalı" }
 *       503: { description: "SIGNING_KEY_MISSING — sunucuda imza anahtarı yok (uydurma anahtar üretilmez)" }
 */
router.get('/signing-key', imzaAnahtariHandler);

/**
 * @openapi
 * /sk/terminal/markets:
 *   get:
 *     summary: Dört pazar (BTC, ETH, SOL, JUP) — donmuş ücret tablosu + besleme hâli
 *     description: >
 *       feed.status live = son tik ≤ 5 s (strike ile aynı TAZE_MS); offline'da
 *       price son görülen tik, ageMs yaşı (yoksa null). Yedek fiyat yok.
 *     tags: [SK]
 *     responses:
 *       200: { description: "[{ id, symbol, name, openFeeBps, closeFeeBps, borrowPctPerHour, slippageBps, impactUsdPerBps, feed: { status, ageMs, price } }]" }
 *       404: { description: "SK_TERMINAL_ENABLED kapalı" }
 *       503: { description: "FEED_UNAVAILABLE — Redis okunamıyor" }
 */
router.get('/markets', pazarlarHandler);

/**
 * @openapi
 * /sk/terminal/quote:
 *   post:
 *     summary: Sunucu kotasyonu — canlı tikle, bu klavyenin kaldıracıyla (Fun 1,0×)
 *     tags: [SK]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [marketId, side, margin, mode]
 *             properties:
 *               marketId: { type: string, enum: [BTC, ETH, SOL, JUP] }
 *               side: { type: string, enum: [long, short] }
 *               margin: { type: number, description: sanal $ (cent'e iner) }
 *               mode: { type: string, enum: [fun, ranked] }
 *     responses:
 *       200: { description: "Quote (size, qty, entryPrice, openFee, impactFee, slippageUsd, closeFee, borrowPerHour, collateral, liqPrice, openCosts) + exitSlippageUsd (KARAR 161 a: çıkış kayması tahmini, şimdiki mark'ta kapanışın kuralıyla; her kotasyonda dolu) + leverage + battery{gold,h2o,networkFeeH2o} + markPrice + priceAt + keyboard{id|null, name, tier, plus, leverage, serial, legend, trialEndsAt} (S2-b': kuşanılmış klavye; id null = varsayılan yuva Standard +0)" }
 *       409: { description: "PRICE_OFFLINE · RANKED_NOT_OPEN · TRIAL_IN_RANKED · ACCOUNT_REQUIRED" }
 */
router.post('/quote', validator(kotasyonSchema), kotasyonHandler);

/**
 * @openapi
 * /sk/terminal/positions:
 *   post:
 *     summary: Pozisyon aç (Fun; tek transaction — batarya gold + teminat + satır)
 *     tags: [SK]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [marketId, side, margin, mode, clientKey]
 *             properties:
 *               marketId: { type: string, enum: [BTC, ETH, SOL, JUP] }
 *               side: { type: string, enum: [long, short] }
 *               margin: { type: number }
 *               mode: { type: string, enum: [fun, ranked] }
 *               tp: { type: number, nullable: true }
 *               sl: { type: number, nullable: true }
 *               trailPct: { type: number, nullable: true }
 *               clientKey: { type: string, description: idempotent açılış anahtarı }
 *     responses:
 *       201: { description: "PositionDTO (id, marketId, side, mode, rulesVersion, leverage, marginUsd, collateralUsd, sizeUsd, qty, entryPrice, markAtOpen, openedAt, tp, sl, trailPct, trailAnchor, feeSnapshot, costsSoFar{open, impact, slipEntry}, liqPrice, status, keyboard{id|null, name, tier, plus, leverage, serial, legend, trialEndsAt}|null). S2-b': kaldıraç kuşanılmış klavyeden (SK_TERMINAL_KLAVYE_ENABLED), yuva o klavye; her yeni açılış seriyi işler (recordActivity EXECUTE)." }
 *       200: { description: "aynı clientKey — aynı satırın PositionDTO'su" }
 *       402: { description: "NO_FUNDS" }
 *       409: { description: "PRICE_OFFLINE · POSITION_OPEN (bu klavyede açık var) · NO_BATTERY · RANKED_NOT_OPEN · TRIAL_IN_RANKED (deneme klavyesi Fun'da kalır) · KEYBOARD_CHANGED (kuşanma/forge arada değişti) · ACCOUNT_REQUIRED · MATCH_MARKET { marketId } (matchId verildi, maç bu piyasada oynanıyor)" }
 *       422: { description: "TRIGGER_INVALID { field: tp|sl|trailPct } · MARGIN_TOO_SMALL" }
 *   get:
 *     summary: Açık pozisyonlar — tek liste (SK_1 + CH_13; her satır rulesVersion taşır)
 *     tags: [SK]
 *     responses:
 *       200: { description: "{ open: PositionDTO[] } — CH_13 satırında SK_1'e özgü alanlar null, mode classic" }
 */
router.post('/positions', validator(acilisSchema), acilisHandler);
router.get('/positions', pozisyonlarHandler);

/**
 * @openapi
 * /sk/terminal/positions/{id}/triggers:
 *   patch:
 *     summary: TP / SL / trailing değiştir (null = kaldır, alan yok = dokunma)
 *     description: Trail ilk kez konunca trailAnchor = şimdiki tik; bu yüzden canlı tik gerekir.
 *     tags: [SK]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string, format: uuid } }
 *     responses:
 *       200: { description: "PositionDTO" }
 *       404: { description: "POSITION_NOT_FOUND" }
 *       409: { description: "PRICE_OFFLINE · POSITION_STATE_CHANGED" }
 *       422: { description: "TRIGGER_INVALID { field }" }
 */
router.patch('/positions/:id/triggers', validator(tetikSchema), tetikHandler);

/**
 * @openapi
 * /sk/terminal/positions/{id}/close:
 *   post:
 *     summary: Manuel kapanış — kapanış karnesi (ClosedTradeDTO, imzalı ya da imzasız)
 *     description: >
 *       Sayılar imzalanan kaydın sayılarıdır; signature/signatureKeyId/signatureVersion
 *       üçü birlikte null olabilir (sunucuda anahtar yokken kapanış; K4).
 *       Aynı clientKey ile tekrar → 200 aynı karne. Pozisyonu başka yol kapattıysa
 *       (gözcü tetiği, "hepsini kapat", Classic kapanışı) → 409 POSITION_STATE_CHANGED
 *       {positionId, reason}; karne GET /trades'te.
 *     tags: [SK]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string, format: uuid } }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { type: object, required: [clientKey], properties: { clientKey: { type: string } } }
 *     responses:
 *       200: { description: "ClosedTradeDTO { id, marketId, side, mode, leverage, marginUsd, sizeUsd, entryPrice, exitPrice, openedAt, closedAt, reason, payoutUsd, pnlNetUsd, pnlPct, gross, costs{open,impact,slippage,borrow,close,total}, breakEvenMovePct, movePct, atr15m, signature, signatureKeyId, signatureVersion }" }
 *       404: { description: "POSITION_NOT_FOUND" }
 *       409: { description: "PRICE_OFFLINE (pozisyon açık kalır) · POSITION_STATE_CHANGED (başka yol önce kapattı; details.reason)" }
 */
router.post('/positions/:id/close', validator(kapanisSchema), kapanisHandler);

/**
 * @openapi
 * /sk/terminal/trades:
 *   get:
 *     summary: İmzalı işlem kaydı (en yeni önce) + bu UTC ayın toplam maliyeti
 *     tags: [SK]
 *     parameters:
 *       - { in: query, name: cursor, schema: { type: string, format: uuid } }
 *       - { in: query, name: limit, schema: { type: integer, minimum: 1, maximum: 50 } }
 *     responses:
 *       200: { description: "{ items: ClosedTradeDTO[], next, monthCostsUsd } — S2-b': ClosedTradeDTO + source (terminal|first-strike) + costsGifted; First Strike (SETTLED) aynı listede, reason strike-timer|manual, imzalı (kanon V2); deneme bitişi reason trial-ended. monthCostsUsd yalnız cüzdanın ödediği (hediye maliyet hariç)" }
 */
router.get('/trades', validator(islemlerSchema), islemlerHandler);

/**
 * @openapi
 * /sk/terminal/flow:
 *   get:
 *     summary: Son 10 dk gerçek büyük açılış/likidasyonlar (≥ 1.000.000 $, anonim) + liq10m
 *     tags: [SK]
 *     responses:
 *       200: { description: "{ items: [{ id, kind: open|liquidation, side, marketId, sizeUsd, at }], liq10m: { longs, shorts } } — kimse yoksa boş" }
 */
router.get('/flow', akisHandler);

/**
 * @openapi
 * /sk/terminal/board:
 *   get:
 *     summary: Fun tahtası — bugünkü pencere (00:00 UTC), yalnız gerçek oyuncular
 *     tags: [SK]
 *     responses:
 *       200: { description: "{ players, rows: [{ id, handle, pnlPct, marketId, rank, side, state, position, copyable, keyboard }], me } — boşsa players 0. S2-b': marketId = oyuncunun ŞU AN tuttuğu pozisyonun piyasası, flat/gizli ise null (son kapanan sembol DEĞİL); state live|flat|hidden; position {marketId, side, entryPrice, leverage, keyboard{tier,plus,name}, openedAt, ageMs, pnlPct|null}; hideLive → hidden (piyasa/yön/giriş yok); blockCopy → copyable false" }
 */
router.get('/board', tahtaHandler);

/**
 * @openapi
 * /sk/terminal/board/{userId}/copy:
 *   post:
 *     summary: Tahtadan kopya (S2-b') — oyuncunun CANLI pozisyonunun piyasası + yönü
 *     description: >
 *       Prototip BoardPanel: kopya yalnız piyasa ve yönü forma yazar; kaldıraç kopyalayanın
 *       kuşanılı klavyesinden (keyboard), teminatı ve tuşu oyuncu seçer. Pozisyon açmaz.
 *     tags: [SK]
 *     parameters:
 *       - { in: path, name: userId, required: true, schema: { type: string } }
 *     responses:
 *       200: { description: "{ marketId, side, from: { id, handle }, keyboard: KlavyeOzeti }" }
 *       404: { description: PLAYER_NOT_FOUND · SK_TERMINAL_ENABLED kapalı }
 *       409: { description: COPY_BLOCKED (oyuncu gizli ya da kopyayı kapattı) · NOTHING_TO_COPY (flat) }
 */
router.post('/board/:userId/copy', validator(kopyaSchema), kopyaHandler);

/**
 * @openapi
 * /sk/terminal/privacy:
 *   get:
 *     summary: Tahta gizliliği (S2-b'; prototip craftPrivacy)
 *     tags: [SK]
 *     responses:
 *       200: { description: "{ hideLive, blockCopy } — satır yoksa ikisi de false" }
 *   put:
 *     summary: Tahta gizliliğini yaz — hideLive satırı canlı pozisyonun piyasasını/yönünü/girişini taşımaz; blockCopy kopyayı 409'a düşürür
 *     tags: [SK]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               hideLive: { type: boolean }
 *               blockCopy: { type: boolean }
 *     responses:
 *       200: { description: "{ hideLive, blockCopy } (yeni hâl)" }
 *       400: { description: alan yok ya da bilinmeyen alan }
 */
router.get('/privacy', gizlilikOkuHandler);
router.put('/privacy', validator(gizlilikSchema), gizlilikYazHandler);

/**
 * @openapi
 * /sk/terminal/lanes:
 *   get:
 *     summary: Ranked kulvarı — bu pencerede işlem yoksa null (Ranked bugün kapalı)
 *     tags: [SK]
 *     responses:
 *       200: { description: "{ tradePnlAvg, accountPct, cutoffAt }" }
 */
router.get('/lanes', kulvarHandler);

/**
 * @openapi
 * /sk/terminal/token-card/{market}:
 *   get:
 *     summary: Token karnesi — gerçek kaynak bağlanana dek dürüst kapalı
 *     tags: [SK]
 *     parameters:
 *       - { in: path, name: market, required: true, schema: { type: string } }
 *     responses:
 *       503: { description: "SOURCE_OFFLINE" }
 */
router.get('/token-card/:market', tokenKartiHandler);

export default router;
