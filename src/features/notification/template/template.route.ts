import { Router } from 'express';
import {
  createNotificationTemplateHandler,
  createNotificationTemplateVariantHandler,
  getNotificationTemplateByIdHandler,
  getNotificationTemplatesHandler,
  getNotificationVariantTemplatesHandler,
} from './template.controller';
import { validator } from '../../../core/middlewares/validator';
import {
  createNotificationTemplateRequestSchema,
  createNotificationTemplateVariantRequestSchema,
} from './template.schema';
import { listItemRequestSchema } from '../../../core/types/schema';
import { requirePermission } from '../../../core/middlewares/permission';

const router = Router();

/**
 * @openapi
 * /notifications/templates:
 *   post:
 *     summary: Bildirim şablonu oluştur (Admin)
 *     tags: [NotificationTemplate]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [name, title, body, type]
 *             properties:
 *               name:
 *                 type: string
 *               title:
 *                 type: string
 *               body:
 *                 type: string
 *               type:
 *                 type: string
 *     responses:
 *       201:
 *         description: Şablon oluşturuldu
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 *   get:
 *     summary: Bildirim şablonlarını listele (Admin)
 *     tags: [NotificationTemplate]
 *     parameters:
 *       - $ref: '#/components/parameters/PageParam'
 *       - $ref: '#/components/parameters/SizeParam'
 *     responses:
 *       200:
 *         description: Şablon listesi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ListResponse'
 */
router.post(
  '/',
  validator(createNotificationTemplateRequestSchema),
  requirePermission('notification/template/CREATE', ['ADMIN']),
  createNotificationTemplateHandler,
);

/**
 * @openapi
 * /notifications/templates/{id}/variants:
 *   post:
 *     summary: Şablon varyantı oluştur (Admin)
 *     tags: [NotificationTemplate]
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
 *             required: [locale, title, body]
 *             properties:
 *               locale:
 *                 type: string
 *                 example: tr
 *               title:
 *                 type: string
 *               body:
 *                 type: string
 *     responses:
 *       201:
 *         description: Varyant oluşturuldu
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 *   get:
 *     summary: Şablon varyantlarını listele (Admin)
 *     tags: [NotificationTemplate]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Varyant listesi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ListResponse'
 */
router.post(
  '/:id/variants',
  validator(createNotificationTemplateVariantRequestSchema),
  requirePermission('notification/template/CREATE', ['ADMIN']),
  createNotificationTemplateVariantHandler,
);
router.get(
  '/',
  validator(listItemRequestSchema),
  requirePermission('notification/template/READ', ['ADMIN']),
  getNotificationTemplatesHandler,
);

/**
 * @openapi
 * /notifications/templates/{id}:
 *   get:
 *     summary: Bildirim şablonu getir (Admin)
 *     tags: [NotificationTemplate]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Şablon detayı
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.get(
  '/:id',
  requirePermission('notification/template/READ', ['ADMIN']),
  getNotificationTemplateByIdHandler,
);
router.get(
  '/:id/variants',
  validator(listItemRequestSchema),
  requirePermission('notification/template/READ', ['ADMIN']),
  getNotificationVariantTemplatesHandler,
);

export default router;
