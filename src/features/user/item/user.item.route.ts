import { Router } from 'express';
import {
  getUserGameItemsHandler,
  getUserItemByItemIdHandler,
  getUserItemsHandler,
  getEquippedGameItemsHandler,
  equipUserItemHandler,
  unequipUserItemHandler,
} from './user.item.controller';
import { getEnvanterHaritasiHandler } from './envanter-haritasi.controller';
import { listItemRequestSchema } from '../../../core/types/schema';
import { validator } from '../../../core/middlewares/validator';

const router = Router({ mergeParams: true });

/**
 * @openapi
 * /users/{id}/items:
 *   get:
 *     summary: Kullanıcının itemleri
 *     tags: [UserItem]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *       - $ref: '#/components/parameters/PageParam'
 *       - $ref: '#/components/parameters/SizeParam'
 *       - $ref: '#/components/parameters/CursorParam'
 *       - $ref: '#/components/parameters/LimitParam'
 *       - $ref: '#/components/parameters/SearchParam'
 *       - $ref: '#/components/parameters/SortParam'
 *     responses:
 *       200:
 *         description: Item listesi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ListResponse'
 */
router.get('/', validator(listItemRequestSchema), getUserItemsHandler);

/**
 * @openapi
 * /users/{id}/items/game/{gameSlug}:
 *   get:
 *     summary: Kullanıcının oyuna ait itemleri
 *     description: >-
 *       Sahip olunan (kullanılabilir adedi > 0) eşya satırları. `UserItem`
 *       `(userId, itemId, level)` başına tek satırdır; aynı `itemCode` farklı
 *       seviyede ayrı satır döner. `level` satırın gerçek seviyesi, DB
 *       `UserItem.level` (KARAR 106 K2, add-only; kuşanılmamış satırda da dolu).
 *     tags: [UserItem]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *       - in: path
 *         name: gameSlug
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Oyun itemleri
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 data:
 *                   type: array
 *                   items:
 *                     type: object
 *                     required: [id, itemCode, name, availableQuantity, equippedCount, level]
 *                     properties:
 *                       id: { type: string, description: 'UserItem id (satır)' }
 *                       name: { type: string }
 *                       description: { type: string }
 *                       imageUrl: { type: string }
 *                       metadata: { type: object, nullable: true }
 *                       itemCode: { type: string }
 *                       categoryId: { type: string, nullable: true }
 *                       availableQuantity: { type: integer }
 *                       equippedCount: { type: integer }
 *                       level: { type: integer, description: 'Satırın seviyesi (UserItem.level, default 0)' }
 */
router.get('/game/:gameSlug', getUserGameItemsHandler);

/**
 * @openapi
 * /users/{id}/items/equipped/{gameSlug}:
 *   get:
 *     summary: Kullanıcının oyun için donatılmış itemleri
 *     tags: [UserItem]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *       - in: path
 *         name: gameSlug
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Donatılmış itemler
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.get('/equipped/:gameSlug', getEquippedGameItemsHandler);

/**
 * @openapi
 * /users/{id}/items/equip:
 *   post:
 *     summary: Item donat
 *     tags: [UserItem]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [userItemId, gameSlug, slot]
 *             properties:
 *               userItemId:
 *                 type: string
 *               gameSlug:
 *                 type: string
 *               slot:
 *                 type: integer
 *                 minimum: 1
 *                 maximum: 3
 *     responses:
 *       200:
 *         description: Item donatıldı
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.post('/equip', equipUserItemHandler);

/**
 * @openapi
 * /users/{id}/items/equip/{gameSlug}/{slot}:
 *   delete:
 *     summary: Item donanımını kaldır
 *     tags: [UserItem]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *       - in: path
 *         name: gameSlug
 *         required: true
 *         schema:
 *           type: string
 *       - in: path
 *         name: slot
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Donanım kaldırıldı
 */
router.delete('/equip/:gameSlug/:slot', unequipUserItemHandler);

/**
 * @openapi
 * /users/{id}/items/harita:
 *   get:
 *     summary: Envanter haritası — sahip olunan VE olunmayan her ACTIVE kalem
 *     description: >
 *       Her kart, o eşyanın BUGÜN açık kanallarını taşır (kazanım kanalları
 *       brandGold ve önce; ödeme kanalı nötr ve sonda). Bayrağı kapalı kanal
 *       listelenmez. Sahip olunan kopyada kart kökeni gösterir.
 *     tags: [UserItem]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Harita kartları
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
// ⚠ SIRA ÖNEMLİ: `/:itemId` her şeyi yakalar; `harita` ONDAN ÖNCE tanımlanır.
router.get('/harita', getEnvanterHaritasiHandler);

/**
 * @openapi
 * /users/{id}/items/{itemId}:
 *   get:
 *     summary: Kullanıcının itemini getir
 *     tags: [UserItem]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *       - in: path
 *         name: itemId
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Item detayı
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.get('/:itemId', getUserItemByItemIdHandler);

export default router;

