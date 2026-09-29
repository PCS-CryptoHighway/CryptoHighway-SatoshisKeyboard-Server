import {
  createMergefallHandler,
  finishMergefallHandler,
  submitMergefallScoreHandler,
} from './mergefall.controller';
import { Router } from 'express';
import { roomRouterFor } from '../room/room.route';
import btcFallV2Router from './v2.route';

const router = Router();

// BTC Fall v2 (M4 · S5-d): `/v2` uçları + 1.3 uçlarının SK_2 koruması — eski uçlardan ÖNCE.
router.use(btcFallV2Router);

// 🔴 ORTAK ODA MODÜLÜ — MergeFall artık kendi oda sistemini YAZMIYOR.
//
// Ölçüm (2026-08-26): `Room` modeli ZATEN oyundan bağımsızdı (`gameId` bir FK,
// `Game` tablosunda beş kayıt) ama oda uçları `photon/minerift/room/` altına
// gömülüydü ve servisin içinde `slug: 'minerift'` HARDCODE duruyordu. Yani
// soyutlama vardı, TEK BİR SATIR onu tek oyuna kilitliyordu.
//
// MergeFall'a `create/join/leave/cancel/list` kazandırmanın iki yolu vardı:
// modülü kopyalamak ya da paylaşmak. Kopya, üçüncü oyunda ÜÇÜNCÜ kopyayı
// doğururdu — bu deponun kayıtlı kusuru. Paylaşım seçildi.
//
// ⚠ `/photon/minerift/rooms` yolu AYNEN korundu; bu ekleme bir taşıma değil
//   bir GENİŞLEMEDİR.
router.use('/rooms', roomRouterFor('mergefall'));

/**
 * @openapi
 * /photon/mergefall:
 *   post:
 *     summary: Mergefall oyunu oluştur
 *     tags: [Mergefall]
 *     responses:
 *       201:
 *         description: Oyun oluşturuldu
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.post('/', createMergefallHandler);

/**
 * @openapi
 * /photon/mergefall/{id}/score:
 *   post:
 *     summary: Mergefall skoru gönder
 *     tags: [Mergefall]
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
router.post('/:id/score', submitMergefallScoreHandler);

/**
 * @openapi
 * /photon/mergefall/{id}/finish:
 *   post:
 *     summary: Mergefall oyununu bitir
 *     tags: [Mergefall]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Oyun bitti
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.post('/:id/finish', finishMergefallHandler);

export default router;
