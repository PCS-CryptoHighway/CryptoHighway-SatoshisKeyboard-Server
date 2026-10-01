/**
 * SK·AI uçları — `/sk/agent*` (S6 · sk-ajan, 2026-10-01; M1D-MIMARI-NOTU §2.10
 * "watch/condition sunucu bildirimi ister").
 *
 * Bu yönlendirici `sk.kimlikli.route` içinde `skModulKapisi(SK_AJAN_ENABLED)`
 * ARKASINA bağlanır: bayrak kapalıyken yüzey yoktur (404). Worker
 * (`workers/sk-ajan.worker.ts`) de kullanıcı başına aynı bayrağa bakar.
 *
 * Koşul İŞLEM AÇMAZ: tetiklenince ajan akışına bir öneri düşer (`then` formu
 * doldurur), tuşa oyuncu basar.
 */
import { Router } from 'express';

import { validator } from '../../core/middlewares/validator';
import {
  akisHandler,
  akisOkunduHandler,
  duyurularHandler,
  duyurularOkunduHandler,
  durumHandler,
  izleHandler,
  izleSchema,
  izlemeyiBirakHandler,
  izlemeyiBirakSchema,
  kosulEkleHandler,
  kosulIptalHandler,
  kosulSchema,
  kosullariTemizleHandler,
  sayfaSchema,
  tercihHandler,
  tercihSchema,
  tercihYazHandler,
} from './ajan.controller';
import { SK_AJAN_BAYRAGI } from './ajan.service';

export { SK_AJAN_BAYRAGI };

const router = Router();

/**
 * @openapi
 * /sk/agent:
 *   get:
 *     summary: SK·AI durumu — kapsam (kademe), izlenen pazarlar, bekleyen koşullar, bildirim tercihi, okunmamış
 *     description: >
 *       Kapsam kuşanılmış klavyenin kademesinden (prototip `AGENT_SCOPE`): Standard 1 izleme / 0 koşul …
 *       PAL 4 / 12. Klavye yok, EMBER ya da trial bitti → Standard.
 *     tags: [SK]
 *     responses:
 *       200: { description: "{ tier, scope:{watches,conditions,deep,crossMarket}, markets, watches:[market], conditions:[ConditionDTO], notify:{optIn}, unread:{feed,notices} }" }
 *       404: { description: SK_BOOTSTRAP_ENABLED ya da SK_AJAN_ENABLED kapalı }
 *       409: { description: ACCOUNT_REQUIRED }
 */
router.get('/', durumHandler);

/**
 * @openapi
 * /sk/agent/watch:
 *   post:
 *     summary: Pazar(lar)ı izlemeye al — 5 dk'da eşiği aşan hareket ajan akışına düşer
 *     description: Eşikler BTC 0,4 · ETH 0,6 · SOL 0,8 · JUP 1,2 (% / 5 dk). Sınır aşılırsa hiçbir şey eklenmez.
 *     tags: [SK]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [markets]
 *             properties:
 *               markets: { type: array, items: { type: string, enum: [BTC, ETH, SOL, JUP] } }
 *     responses:
 *       200: { description: "{ watches, limit }" }
 *       400: { description: UNKNOWN_MARKET }
 *       409: { description: WATCH_LIMIT · ACCOUNT_REQUIRED }
 */
router.post('/watch', validator(izleSchema), izleHandler);

/**
 * @openapi
 * /sk/agent/unwatch:
 *   post:
 *     summary: İzlemeyi bırak — `markets` yoksa hepsi
 *     tags: [SK]
 *     responses:
 *       200: { description: "{ removed, watches }" }
 *       400: { description: UNKNOWN_MARKET }
 */
router.post('/unwatch', validator(izlemeyiBirakSchema), izlemeyiBirakHandler);

/**
 * @openapi
 * /sk/agent/conditions:
 *   post:
 *     summary: Koşul kur ("alert sol above 100 then long") — tetiklenince yalnız ÖNERİ, işlem açılmaz
 *     tags: [SK]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [market, op, price]
 *             properties:
 *               market: { type: string, enum: [BTC, ETH, SOL, JUP] }
 *               op: { type: string, enum: [above, below] }
 *               price: { type: number }
 *               then: { type: string, enum: [long, short], nullable: true }
 *     responses:
 *       201: { description: ConditionDTO }
 *       400: { description: UNKNOWN_MARKET · INVALID_CONDITION }
 *       409: { description: CONDITIONS_LOCKED (Standard) · CONDITION_LIMIT · ACCOUNT_REQUIRED }
 */
router.post('/conditions', validator(kosulSchema), kosulEkleHandler);

/**
 * @openapi
 * /sk/agent/conditions/clear:
 *   post:
 *     summary: '"clear alerts" — bekleyen koşulların hepsi iptal (satır kalır, CANCELLED)'
 *     tags: [SK]
 *     responses:
 *       200: { description: "{ cleared }" }
 */
router.post('/conditions/clear', kosullariTemizleHandler);

/**
 * @openapi
 * /sk/agent/conditions/{id}:
 *   delete:
 *     summary: Tek koşulu iptal et (CANCELLED; silinmez)
 *     tags: [SK]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string } }
 *     responses:
 *       200: { description: ConditionDTO }
 *       404: { description: CONDITION_NOT_FOUND }
 *       409: { description: CONDITION_FIRED }
 */
router.delete('/conditions/:id', kosulIptalHandler);

/**
 * @openapi
 * /sk/agent/feed:
 *   get:
 *     summary: Ajan akışı — kendiliğinden söylediği her şey (yeniden eskiye, imleçli)
 *     tags: [SK]
 *     parameters:
 *       - { in: query, name: cursor, schema: { type: string }, description: "Önceki sayfanın son mesaj id'si (nextCursor)" }
 *       - { in: query, name: limit, schema: { type: integer, minimum: 1, maximum: 60 } }
 *     responses:
 *       200: { description: "{ messages:[{id, kind, notice, noticeKind, data, text:{en,tr}, createdAt, readAt, pushed}], unread, nextCursor }" }
 *       400: { description: INVALID_CURSOR }
 */
router.get('/feed', validator(sayfaSchema), akisHandler);

/**
 * @openapi
 * /sk/agent/feed/read:
 *   post:
 *     summary: Ajan akışını okundu say (hepsi)
 *     tags: [SK]
 *     responses:
 *       200: { description: "{ read }" }
 */
router.post('/feed/read', akisOkunduHandler);

/**
 * @openapi
 * /sk/agent/notices:
 *   get:
 *     summary: Zil — üç an (likidasyon yakın · kesim ödülü/yok · ilk 100'den düşüş); push tercihinden BAĞIMSIZ
 *     tags: [SK]
 *     parameters:
 *       - { in: query, name: cursor, schema: { type: string } }
 *       - { in: query, name: limit, schema: { type: integer, minimum: 1, maximum: 60 } }
 *     responses:
 *       200: { description: "{ notices:[{id, kind: liquidation|reward|dropped, title:{en,tr}, body:{en,tr}, data, at, read, pushed}], unread, nextCursor }" }
 *       400: { description: INVALID_CURSOR }
 */
router.get('/notices', validator(sayfaSchema), duyurularHandler);

/**
 * @openapi
 * /sk/agent/notices/read:
 *   post:
 *     summary: Zili okundu say (yalnız üç an)
 *     tags: [SK]
 *     responses:
 *       200: { description: "{ read }" }
 */
router.post('/notices/read', duyurularOkunduHandler);

/**
 * @openapi
 * /sk/agent/notify:
 *   get:
 *     summary: '"On · three moments only" tercihi — KAPALI doğar'
 *     tags: [SK]
 *     responses:
 *       200: { description: "{ optIn, moments: [liquidation, reward, dropped] }" }
 *   put:
 *     summary: Tercihi yaz — açıkken yalnız üç an push olur (CH bildirim tercihi ayrıca geçerli)
 *     tags: [SK]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [optIn]
 *             properties:
 *               optIn: { type: boolean }
 *     responses:
 *       200: { description: "{ optIn, moments }" }
 *       400: { description: Gövde geçersiz }
 */
router.get('/notify', tercihHandler);
router.put('/notify', validator(tercihSchema), tercihYazHandler);

export default router;
