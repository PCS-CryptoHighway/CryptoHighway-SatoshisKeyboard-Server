"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const fight_arena_schema_1 = require("./fight-arena.schema");
const express_1 = require("express");
const validator_1 = require("../../../core/middlewares/validator");
const fight_arena_controller_1 = require("./fight-arena.controller");
const schema_1 = require("../../../core/types/schema");
const router = (0, express_1.Router)();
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
router.post('/', (0, validator_1.validator)(fight_arena_schema_1.createFightArenaRequestSchema), fight_arena_controller_1.createFightArenaHandler);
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
router.post('/:id/join', (0, validator_1.validator)(fight_arena_schema_1.joinFightArenaRequestSchema), fight_arena_controller_1.joinFightArenaHandler);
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
router.post('/:id/quit', fight_arena_controller_1.quitFightArenaHandler);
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
router.post('/:id/ready', fight_arena_controller_1.readyToStartParticipantHandler);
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
router.delete('/:id', fight_arena_controller_1.cancelFightArenaHandler);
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
router.post('/:id/run', fight_arena_controller_1.runFightArenaHandler);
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
router.post('/:id/complete', (0, validator_1.validator)(fight_arena_schema_1.completeFightArenaRequestSchema), fight_arena_controller_1.completeFightArenaHandler);
router.get('/', (0, validator_1.validator)(schema_1.listItemRequestSchema), fight_arena_controller_1.listFightArenasHandler);
router.get('/:id', fight_arena_controller_1.getFightArenaHandler);
exports.default = router;
//# sourceMappingURL=fight-arena.route.js.map