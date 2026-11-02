import { Router } from 'express';
import {
  createBarterHandler,
  setBarterItemsHandler,
  lockBarterHandler,
  cancelBarterHandler,
  listBartersHandler,
} from './barter.controller';

const router = Router();

/**
 * @openapi
 * /barters:
 *   post:
 *     summary: Takas teklifi aç (item ↔ item, para YOK)
 *     description: Yalnız arkadaşla, yalnız engelsiz ilişkide. Teklif 30 dk sonra düşer.
 *     tags: [Barter]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [toUserId]
 *             properties:
 *               toUserId: { type: string }
 *     responses:
 *       201: { description: Teklif açıldı }
 *       403: { description: BARTER_NOT_FRIEND · BARTER_BLOCKED }
 *   get:
 *     summary: Açık takas teklifleri (iki yön)
 *     tags: [Barter]
 *     responses:
 *       200: { description: Teklifler }
 */
router.post('/', createBarterHandler);
router.get('/', listBartersHandler);

/**
 * @openapi
 * /barters/{id}/items:
 *   put:
 *     summary: Kendi masanı AYARLA (tam liste — ekleme değil, değiştirme)
 *     description: >
 *       🔴 Masaya her dokunuş İKİ KİLİDİ BİRDEN düşürür. Son-saniye değişimi
 *       saldırısına karşı yapısal koruma budur: masayı değiştiren taraf,
 *       karşı tarafın onayını da geçersiz kılar.
 *     tags: [Barter]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [items]
 *             properties:
 *               items:
 *                 type: array
 *                 items:
 *                   type: object
 *                   required: [userItemId, quantity]
 *                   properties:
 *                     userItemId: { type: string }
 *                     quantity: { type: integer, minimum: 1 }
 *     responses:
 *       200: { description: "Masa güncellendi, iki kilit düştü" }
 *       400: { description: BARTER_CURRENCY · BARTER_DUPLICATE_ITEM · BARTER_BAD_QUANTITY }
 *       403: { description: BARTER_NOT_PARTY · BARTER_NOT_OWNER }
 */
router.put('/:id/items', setBarterItemsHandler);

/**
 * @openapi
 * /barters/{id}/lock:
 *   post:
 *     summary: Kendi tarafını kilitle (iki kilit kapanınca takas YÜRÜR)
 *     description: >
 *       Yürütme tek transaction — yarım takas yoktur. `origin: PURCHASE`
 *       kopya taşınamaz (GEREK-1353, kural transferin kendisinde).
 *     tags: [Barter]
 *     responses:
 *       200: { description: Kilitlendi ya da takas tamamlandı }
 *       400: { description: BARTER_EMPTY · BARTER_EXPIRED · PURCHASED_ITEM_NOT_TRANSFERABLE }
 *       409: { description: BARTER_RACE — teklif zaten sonuçlanmış }
 */
router.post('/:id/lock', lockBarterHandler);

/**
 * @openapi
 * /barters/{id}:
 *   delete:
 *     summary: Teklifi iptal et (her iki taraf da yapabilir, gerekçe sorulmaz)
 *     tags: [Barter]
 *     responses:
 *       200: { description: İptal edildi }
 */
router.delete('/:id', cancelBarterHandler);

export default router;
