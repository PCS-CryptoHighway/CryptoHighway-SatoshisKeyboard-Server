import { Router } from 'express';
import {
  createOrderHandler,
  getOrdersHandler,
  closeOrderHandler,
  editOrderHandler,
} from './deployment.controller';
import { validator } from '../../../core/middlewares/validator';
import { createOrderRequestSchema } from './deployment.schema';

const router = Router();

//TODO: TESTLER YAZILACAK

/**
 * @openapi
 * /processing-queue:
 *   post:
 *     summary: Deployment oluştur
 *     tags: [Leverage]
 *     parameters:
 *       - in: header
 *         name: X-Side-Semantics
 *         required: false
 *         schema:
 *           type: string
 *           enum: ['2']
 *         description: >-
 *           Emri açan istemcinin `side` sözlüğü. `2` gönderilirse emir
 *           "V2" olarak işaretlenir: "Long" = REINFORCE kabul edilir ve
 *           LIMIT emri piyasanın ALTINDA bekler. Başlık gönderilmezse emir
 *           legacy (V1) sayılır — "Long" = ATTACK — ve bugünkü dolum kuralı
 *           birebir uygulanır. Eski sunucu sürümleri bu başlığı sessizce yok
 *           sayar; bu yüzden gövde alanı değil BAŞLIK kullanılır (gövde
 *           şeması `.strict()`, bilinmeyen gövde alanı 400 üretir).
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [coin, side, powerMultiplier, amount, type]
 *             properties:
 *               coin:
 *                 type: string
 *                 example: BTC
 *               side:
 *                 type: string
 *                 description: >-
 *                   Ham enum (ATTACK = düşüşten kazanır, REINFORCE =
 *                   yükselişten kazanır) TERCİH EDİLEN gönderim biçimidir —
 *                   anlamı sabittir ve her backend sürümünde aynı satırı
 *                   üretir. Kolaylık olsun diye LONG (= REINFORCE) ve SHORT
 *                   (= ATTACK) da kabul edilir.
 *                   NOT: yanıttaki `side` alanı tarihsel nedenle bunun TERSİ
 *                   kelimeyi taşır (donuk); doğru yön için yanıttaki
 *                   `direction` alanını okuyun.
 *                 enum: [ATTACK, REINFORCE, LONG, SHORT]
 *               powerMultiplier:
 *                 type: integer
 *                 minimum: 1
 *               amount:
 *                 type: number
 *               type:
 *                 type: string
 *                 enum: [MARKET, LIMIT]
 *               limitPrice:
 *                 type: number
 *               trailPct:
 *                 type: number
 *                 exclusiveMinimum: 0
 *                 exclusiveMaximum: 100
 *                 nullable: true
 *                 description: >-
 *                   S1-h30 (YALNIZ EKLEME) — trailing stop yüzdesi. BTC · ETH ·
 *                   SOL'de yeni pozisyon SK_1 kuralıyla açılır (%0,1 açılış ve
 *                   kapanış ücreti, trailing, harvest yok; fiyat yalnız canlı
 *                   tik ≤ 5 s). Aralık dışı ya da SK_1 olmayan pazarda (PAXG)
 *                   422 `TRIGGER_INVALID {field:"trailPct"}`. LIMIT emrinde
 *                   dolumda pozisyona taşınır.
 *     responses:
 *       201:
 *         description: >-
 *           Deployment oluşturuldu. Gövde h30 öncesiyle aynı; tek ek anahtar
 *           `trailPct` (null olabilir).
 *       422:
 *         description: >-
 *           `TRIGGER_INVALID {field:"trailPct"}` · `MARGIN_TOO_SMALL
 *           {field:"margin", leverage, maxLeverage}` — bu kaldıraçla %0,1
 *           ücret ve maliyetler teminatı bitirir, pozisyon açılışta likide
 *           olurdu; `maxLeverage` bu teminatla taşınabilen en büyük kaldıraç.
 *       503:
 *         description: >-
 *           `PRICE_FEED_UNAVAILABLE` — canlı tik yok (SK_1 pazarı) ya da
 *           grid fiyatı ölçülmemiş (CH_13 pazarı); emir yazılmaz, para oynamaz.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 *   get:
 *     summary: Kullanıcının deployment listesi
 *     tags: [Leverage]
 *     responses:
 *       200:
 *         description: Deployment listesi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.post('/', validator(createOrderRequestSchema), createOrderHandler);
router.get('/', getOrdersHandler);

/**
 * @openapi
 * /processing-queue/{id}/close:
 *   post:
 *     summary: Deployment kapat
 *     tags: [Leverage]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Deployment kapatıldı
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.post('/:id/close', closeOrderHandler);

/**
 * @openapi
 * /processing-queue/{id}:
 *   put:
 *     summary: Deployment güncelle
 *     tags: [Leverage]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               limitPrice:
 *                 type: number
 *     responses:
 *       200:
 *         description: Deployment güncellendi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.put('/:id', editOrderHandler);

export default router;
