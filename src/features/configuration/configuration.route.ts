import { Router } from 'express';
import { requirePermission } from '../../core/middlewares/permission';
import { validateConfigValue } from './configuration.middleware';
import { listItemRequestSchema } from '../../core/types/schema';
import { validator } from '../../core/middlewares/validator';
import {
  createConfigurationRequestSchema,
  deleteConfigurationRequestSchema,
  getConfigurationRequestSchema,
  updateConfigurationRequestSchema,
} from './configuration.schema';
import {
  createConfigurationHandler,
  deleteConfigurationHandler,
  getConfigurationHandler,
  listConfigurationHandler,
  updateConfigurationHandler,
} from './configuration.controller';

const router = Router();

/**
 * Configuration Routes
 * POST   /      -> Konfigürasyon oluştur
 * PUT    /:id   -> Konfigürasyon güncelle
 * DELETE /:id   -> Konfigürasyon sil
 * GET    /:id   -> Konfigürasyon getir
 * GET    /      -> Konfigürasyon listele
 */

/**
 * @openapi
 * /configurations:
 *   post:
 *     summary: Konfigürasyon oluştur
 *     tags: [Configuration]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [key, value, type]
 *             properties:
 *               key:
 *                 type: string
 *               value:
 *                 type: string
 *               type:
 *                 type: string
 *                 enum: [string, number, boolean, json]
 *               description:
 *                 type: string
 *     responses:
 *       201:
 *         description: Konfigürasyon oluşturuldu
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 *   get:
 *     summary: Konfigürasyonları listele
 *     tags: [Configuration]
 *     parameters:
 *       - $ref: '#/components/parameters/PageParam'
 *       - $ref: '#/components/parameters/SizeParam'
 *       - $ref: '#/components/parameters/SearchParam'
 *     responses:
 *       200:
 *         description: Konfigürasyon listesi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ListResponse'
 */
router.post(
  '/',
  validator(createConfigurationRequestSchema),
  validateConfigValue,
  createConfigurationHandler,
);

/**
 * @openapi
 * /configurations/{id}:
 *   put:
 *     summary: Konfigürasyon güncelle
 *     tags: [Configuration]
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
 *               value:
 *                 type: string
 *               description:
 *                 type: string
 *     responses:
 *       200:
 *         description: Güncellendi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 *   delete:
 *     summary: Konfigürasyon sil
 *     tags: [Configuration]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Silindi
 *   get:
 *     summary: Konfigürasyon getir
 *     tags: [Configuration]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Konfigürasyon detayı
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.put(
  '/:id',
  validator(updateConfigurationRequestSchema),
  validateConfigValue,
  updateConfigurationHandler,
);

router.delete('/:id', validator(deleteConfigurationRequestSchema), deleteConfigurationHandler);

router.get('/:id', validator(getConfigurationRequestSchema), getConfigurationHandler);

router.get('/', validator(listItemRequestSchema), listConfigurationHandler);

export default router;
