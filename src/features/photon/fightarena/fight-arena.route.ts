import {
  createFightArenaRequestSchema,
  joinFightArenaRequestSchema,
  completeFightArenaRequestSchema,
} from './fight-arena.schema';
import { Router } from 'express';
import { validator } from '../../../core/middlewares/validator';
import {
  createFightArenaHandler,
  joinFightArenaHandler,
  quitFightArenaHandler,
  readyToStartParticipantHandler,
  runFightArenaHandler,
  completeFightArenaHandler,
  listFightArenasHandler,
  getFightArenaHandler,
  cancelFightArenaHandler,
} from './fight-arena.controller';
import { listItemRequestSchema } from '../../../core/types/schema';

const router = Router();

/**
 * @openapi
 * /photon/fightarena:
 *   post:
 *     summary: Fight Arena oluştur
 *     tags: [FightArena]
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
 *               gameMode:
 *                 type: string
 *     responses:
 *       201:
 *         description: Arena oluşturuldu
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 *   get:
 *     summary: Fight Arena listesi
 *     tags: [FightArena]
 *     parameters:
 *       - $ref: '#/components/parameters/PageParam'
 *       - $ref: '#/components/parameters/SizeParam'
 *     responses:
 *       200:
 *         description: Arena listesi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ListResponse'
 */
router.post('/', validator(createFightArenaRequestSchema), createFightArenaHandler);

/**
 * @openapi
 * /photon/fightarena/{id}/join:
 *   post:
 *     summary: Fight Arena'ya katıl
 *     tags: [FightArena]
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
 *         description: Katıldı
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.post('/:id/join', validator(joinFightArenaRequestSchema), joinFightArenaHandler);

/**
 * @openapi
 * /photon/fightarena/{id}/quit:
 *   post:
 *     summary: Fight Arena'dan çık
 *     tags: [FightArena]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Çıkıldı
 */
router.post('/:id/quit', quitFightArenaHandler);

/**
 * @openapi
 * /photon/fightarena/{id}/ready:
 *   post:
 *     summary: Başlamaya hazır
 *     tags: [FightArena]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Hazır olarak işaretlendi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.post('/:id/ready', readyToStartParticipantHandler);

/**
 * @openapi
 * /photon/fightarena/{id}:
 *   delete:
 *     summary: Fight Arena'yı iptal et
 *     tags: [FightArena]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: İptal edildi
 *   get:
 *     summary: Fight Arena getir
 *     tags: [FightArena]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Arena detayı
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.delete('/:id', cancelFightArenaHandler);

/**
 * @openapi
 * /photon/fightarena/{id}/run:
 *   post:
 *     summary: Fight Arena'yı başlat
 *     tags: [FightArena]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Arena başlatıldı
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.post('/:id/run', runFightArenaHandler);

/**
 * @openapi
 * /photon/fightarena/{id}/complete:
 *   post:
 *     summary: Fight Arena'yı tamamla
 *     tags: [FightArena]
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
 *             required: [results]
 *             properties:
 *               results:
 *                 type: array
 *                 items:
 *                   type: object
 *                   properties:
 *                     userId:
 *                       type: string
 *                     score:
 *                       type: integer
 *                     rank:
 *                       type: integer
 *     responses:
 *       200:
 *         description: Arena tamamlandı
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.post('/:id/complete', validator(completeFightArenaRequestSchema), completeFightArenaHandler);
router.get('/', validator(listItemRequestSchema), listFightArenasHandler);
router.get('/:id', getFightArenaHandler);
export default router;
