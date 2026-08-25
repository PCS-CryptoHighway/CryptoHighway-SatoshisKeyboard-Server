import { Router } from 'express';
import {
  createRewardCampaignHandler,
  getRewardCampaignByIdHandler,
  getRewardCampaignsHandler,
  updateRewardCampaignHandler,
  getActiveRewardCampaignsHandler,
} from './reward.campaign.controller';
import { validator } from '../../../core/middlewares/validator';
import { requirePermission } from '../../../core/middlewares/permission';
import {
  createRewardCampaignRequestSchema,
  updateRewardCampaignRequestSchema,
} from './reward.campaign.schema';

const router = Router();

/**
 * @openapi
 * /rewards/campaigns:
 *   post:
 *     summary: Ödül kampanyası oluştur (Admin)
 *     tags: [RewardCampaign]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [name, type]
 *             properties:
 *               name:
 *                 type: string
 *               type:
 *                 type: string
 *               rewards:
 *                 type: array
 *                 items:
 *                   type: object
 *               conditions:
 *                 type: object
 *     responses:
 *       201:
 *         description: Kampanya oluşturuldu
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 *   get:
 *     summary: Ödül kampanyalarını listele (Admin)
 *     tags: [RewardCampaign]
 *     responses:
 *       200:
 *         description: Kampanya listesi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.post(
  '/',
  validator(createRewardCampaignRequestSchema),
  requirePermission('reward/campaign/CREATE', ['ADMIN']),
  createRewardCampaignHandler,
);

/**
 * @openapi
 * /rewards/campaigns/{id}:
 *   put:
 *     summary: Ödül kampanyası güncelle (Admin)
 *     tags: [RewardCampaign]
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
 *               name:
 *                 type: string
 *               rewards:
 *                 type: array
 *                 items:
 *                   type: object
 *               conditions:
 *                 type: object
 *     responses:
 *       200:
 *         description: Güncellendi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 *   get:
 *     summary: Ödül kampanyası getir (Admin)
 *     tags: [RewardCampaign]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Kampanya detayı
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.put(
  '/:id',
  validator(updateRewardCampaignRequestSchema),
  requirePermission('reward/campaign/UPDATE', ['ADMIN']),
  updateRewardCampaignHandler,
);

/**
 * 🎁 OYUNCU UCU — aktif kampanyalar. Giriş yeterlidir (emsal:
 * `quest.route.ts` oyuncu uçları `requirePermission` taşımaz).
 *
 * ⚠ SIRA ÖNEMLİ: `/:id`den ÖNCE tanımlanır, yoksa Express `active`i bir id
 * sanar ve istek ADMIN kapısına düşer — kusur aynı şekilde geri gelir.
 */
router.get('/active', getActiveRewardCampaignsHandler);

router.get(
  '/:id',
  requirePermission('reward/campaign/READ', ['ADMIN']),
  getRewardCampaignByIdHandler,
);

router.get('/', requirePermission('reward/campaign/READ', ['ADMIN']), getRewardCampaignsHandler);

export default router;
