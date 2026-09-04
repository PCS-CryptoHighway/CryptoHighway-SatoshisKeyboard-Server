import { Router } from 'express';
import rateLimit from 'express-rate-limit';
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
/**
 * HIZ SINIRI (F11.7, 2026-09-04) — 08-backend-bug:262: bu uç PUBLIC ve
 * SINIRSIZDI; her istek bir doğrulama MAİLİ atar (Gmail SMTP kotası + gönderen
 * itibarı). iOS paylaşım bağlantısı (`?ref=share-ios`) buraya trafik getirmeden
 * ÖNCE kapı. IP başına saatte 5: gerçek insan bir kez ister, maili bulamayıp
 * bir kez daha; 5 bol. `app.set('trust proxy', 1)` → nginx arkasında gerçek IP.
 * Test ortamında 10000 (`PREREG_REQUEST_MAX` ile daraltılır — kapının testi
 * tests/pre-registration/request-limiter.test.ts). Limiter validator'dan ÖNCE:
 * geçersiz gövde de bir istektir, maliyeti sınırın arkasında kalmalı.
 */
const preRegistrationRequestLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: Number(process.env.PREREG_REQUEST_MAX ?? (process.env.NODE_ENV === 'test' ? 10000 : 5)),
  standardHeaders: true,
  legacyHeaders: false,
  message: { ok: false, message: 'Too many requests. Try again in an hour.' },
});

router.post(
  '/request',
  preRegistrationRequestLimiter,
  validator(preRegistrationRequestSchema),
  preRegistrationRequestHandler,
);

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
