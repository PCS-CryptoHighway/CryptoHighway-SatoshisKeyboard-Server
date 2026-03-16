import { Router } from 'express';
import {
  preRegistrationRequestSchema,
  preRegistrationVerifySchema,
} from './pre-registration.schema';
import { validator } from '../../core/middlewares/validator';
import {
  preRegistrationRequestHandler,
  preRegistrationVerifyHandler,
  getPreRegistrationsHandler,
} from './pre-registration.controller';
import { authenticator } from '../../core/middlewares/auth';
import { listItemRequestSchema } from '../../core/types/schema';

const router = Router();

/**
 * @openapi
 * /pre-registrations/request:
 *   post:
 *     summary: Ön kayıt talebi oluştur
 *     tags: [PreRegistration]
 *     security: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [email]
 *             properties:
 *               email:
 *                 type: string
 *                 format: email
 *     responses:
 *       200:
 *         description: Ön kayıt talebi alındı
 *       400:
 *         description: Validation hatası
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
router.post('/request', validator(preRegistrationRequestSchema), preRegistrationRequestHandler);

/**
 * @openapi
 * /pre-registrations/verify:
 *   get:
 *     summary: Ön kaydı doğrula
 *     tags: [PreRegistration]
 *     security: []
 *     parameters:
 *       - in: query
 *         name: token
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Doğrulama başarılı
 *       400:
 *         description: Geçersiz token
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
router.get('/verify', validator(preRegistrationVerifySchema), preRegistrationVerifyHandler);

/**
 * @openapi
 * /pre-registrations:
 *   get:
 *     summary: Ön kayıtları listele (yetkilendirilmiş)
 *     tags: [PreRegistration]
 *     parameters:
 *       - $ref: '#/components/parameters/PageParam'
 *       - $ref: '#/components/parameters/SizeParam'
 *       - $ref: '#/components/parameters/CursorParam'
 *       - $ref: '#/components/parameters/LimitParam'
 *       - $ref: '#/components/parameters/SearchParam'
 *       - $ref: '#/components/parameters/SortParam'
 *     responses:
 *       200:
 *         description: Ön kayıt listesi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ListResponse'
 *       401:
 *         description: Yetkisiz
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
router.get('/', authenticator, validator(listItemRequestSchema), getPreRegistrationsHandler);

export default router;
