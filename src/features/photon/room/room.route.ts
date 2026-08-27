import { Router, type Request } from 'express';
import {
  cancelRoomHandler,
  createRoomHandler,
  getRoomHandler,
  joinRoomHandler,
  leaveRoomHandler,
  getParticipantHandler,
  submitScoreHandler,
  startGameHandler,
  mineHandler,
  getRoomListHandler,
  inviteToRoomHandler,
  declineRoomInviteHandler,
  listMyRoomInvitesHandler,
  listMyRiftKeysHandler,
  getRiftStateHandler,
  getMyActiveRoomHandler,
} from './room.controller';

import {
  createRoomRequestSchema,
  joinRoomRequestSchema,
  submitScoreRequestSchema,
  mineRequestSchema,
  inviteToRoomRequestSchema,
  declineRoomInviteRequestSchema,
} from './room.schema';
import { validator } from '../../../core/middlewares/validator';
import { listItemRequestSchema } from '../../../core/types/schema';
import { requirePermission } from '../../../core/middlewares/permission';

const router = Router();

/**
 * @openapi
 * /photon/minerift/rooms:
 *   post:
 *     summary: Minerift odası oluştur
 *     tags: [Minerift]
 *     requestBody:
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               maxPlayers:
 *                 type: integer
 *               bet:
 *                 type: number
 *     responses:
 *       201:
 *         description: Oda oluşturuldu
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 *   get:
 *     summary: Minerift odaları listele
 *     tags: [Minerift]
 *     parameters:
 *       - $ref: '#/components/parameters/PageParam'
 *       - $ref: '#/components/parameters/SizeParam'
 *     responses:
 *       200:
 *         description: Oda listesi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ListResponse'
 */
router.post('/', validator(createRoomRequestSchema), createRoomHandler);
router.get(
  '/',
  requirePermission('room/READ'),
  validator(listItemRequestSchema),
  getRoomListHandler,
);

/**
 * @openapi
 * /photon/minerift/rooms/{id}/join:
 *   post:
 *     summary: Minerift odasına katıl
 *     tags: [Minerift]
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
 *               bet:
 *                 type: number
 *     responses:
 *       200:
 *         description: Odaya katıldı
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.post('/:id/join', validator(joinRoomRequestSchema), joinRoomHandler);

/**
 * ODA DAVETİ — "party kurma" (2026-08-27).
 *
 * ⚠ SIRA ZORUNLUDUR: `/invites` yolu `/:id`DEN ÖNCE tanımlanır. Sonra
 * gelseydi Express `invites` dizesini bir oda id'si sanardı ve uç sessizce
 * 404 dönerdi — yani özellik VAR ama ULAŞILAMAZ olurdu, ve hiçbir test
 * kırılmazdı ([[feedback_vakum_basari]]).
 */
router.get('/invites', listMyRoomInvitesHandler);

/**
 * RIFT ANAHTARLARI — ⚠ `/:id`DEN ÖNCE (aynı sıra yasası: sonra gelseydi
 * Express `keys` dizesini bir oda id'si sanardı ve uç sessizce 404 dönerdi).
 */
router.get('/keys', listMyRiftKeysHandler);
/**
 * @openapi
 * /rooms/mine:
 *   get:
 *     summary: Çağıranın aktif odası (yoksa null)
 *     tags: [Photon Rooms]
 *     responses:
 *       200: { description: Oda ya da null }
 */
// ⚠ `/:id`DEN ÖNCE — yoksa Express `mine` dizesini bir oda id'si sanar ve uç
// sessizce 404 döner. `/keys` ve `/queue` emsalleriyle aynı tuzak.
router.get('/mine', getMyActiveRoomHandler);
router.post(
  '/invites/:inviteId/decline',
  validator(declineRoomInviteRequestSchema),
  declineRoomInviteHandler,
);
router.post('/:id/invite', validator(inviteToRoomRequestSchema), inviteToRoomHandler);

/**
 * @openapi
 * /photon/minerift/rooms/{id}/leave:
 *   post:
 *     summary: Minerift odasından ayrıl
 *     tags: [Minerift]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Odadan ayrıldı
 */
router.post('/:id/leave', leaveRoomHandler);

/**
 * @openapi
 * /photon/minerift/rooms/{id}/cancel:
 *   post:
 *     summary: Minerift odasını iptal et
 *     tags: [Minerift]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Oda iptal edildi
 */
router.post('/:id/cancel', cancelRoomHandler);
// router.post('/:id/change-host', changeHostHandler);

/**
 * @openapi
 * /photon/minerift/rooms/{id}:
 *   get:
 *     summary: Minerift odası getir
 *     tags: [Minerift]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Oda detayı
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.get('/:id', getRoomHandler);

/**
 * @openapi
 * /photon/minerift/rooms/{id}/participant:
 *   get:
 *     summary: Minerift odası katılımcı bilgisi
 *     tags: [Minerift]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Katılımcı bilgisi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.get('/:id/participant', getParticipantHandler);
/**
 * @openapi
 * /rooms/{id}/rift:
 *   get:
 *     summary: Odanın rift durumu (derinlik · direnç · kalan · sonraki anahtar)
 *     tags: [Photon Rooms]
 *     responses:
 *       200: { description: Rift durumu }
 */
router.get('/:id/rift', getRiftStateHandler);

/**
 * @openapi
 * /photon/minerift/rooms/{id}/submit-score:
 *   post:
 *     summary: Minerift skoru gönder
 *     tags: [Minerift]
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
 *             required: [score]
 *             properties:
 *               score:
 *                 type: integer
 *     responses:
 *       200:
 *         description: Skor gönderildi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.post('/:id/submit-score', validator(submitScoreRequestSchema), submitScoreHandler);

/**
 * @openapi
 * /photon/minerift/rooms/{id}/start-game:
 *   post:
 *     summary: Minerift oyununu başlat
 *     tags: [Minerift]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Oyun başlatıldı
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.post('/:id/start-game', startGameHandler);

/**
 * @openapi
 * /photon/minerift/rooms/{id}/mine:
 *   post:
 *     summary: Minerift madencilik eylemi
 *     tags: [Minerift]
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
 *             required: [x, y]
 *             properties:
 *               x:
 *                 type: integer
 *               y:
 *                 type: integer
 *     responses:
 *       200:
 *         description: Madencilik eylemi gerçekleştirildi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.post('/:id/mine', validator(mineRequestSchema), mineHandler);

/**
 * OYUNA BAĞLI ODA ROUTER'I — tek modül, N oyun.
 *
 * ⚠ SLUG YOLDAN GELİR, GÖVDEDEN DEĞİL. İstemcinin gönderdiği bir slug,
 * oyuncuyu başka bir oyunun odasına sokabilirdi (ve o odayı ilk açan kişi
 * `hostId` kilidini de tüketirdi). Yol neyse oyun odur.
 *
 * Kullanım — her oyun kendi yolunu mount eder, gövde ORTAK kalır:
 *     router.use('/rooms', roomRouterFor('minerift'))
 *     router.use('/rooms', roomRouterFor('mergefall'))
 *
 * ⚠ `/:id/mine` gibi OYUNA ÖZGÜ uçlar burada duruyor ve bu bilinçli: onları
 * ayırmak modülü ikiye bölerdi ve iki dosya bir gün ayrışırdı. Bir uç yalnız
 * bir oyunda anlamlıysa, o oyunun servisi 404 verir — yol seviyesinde değil
 * DAVRANIŞ seviyesinde ayrılır.
 */
export function roomRouterFor(gameSlug: string): Router {
  const bagli = Router();
  bagli.use((req, _res, next) => {
    (req as Request & { gameSlug?: string }).gameSlug = gameSlug;
    next();
  });
  bagli.use(router);
  return bagli;
}

export default router;
