import { Router } from 'express';
import { validator } from '../../core/middlewares/validator';
import {
  loginLimiter,
  registrationLimiter,
  verificationCodeLimiter,
} from '../../core/middlewares/rate-limit';
import {
  checkEmailSchema,
  confirmVerificationSchema,
  resetPasswordSchema,
  verifyRequestSchema,
  checkUsernameSchema,
  loginSchema,
} from './auth.schema';
import {
  checkEmailHandler,
  confirmVerificationHandler,
  resetPasswordHandler,
  sendVerificationCodeHandler,
  checkUsernameHandler,
  checkUserExistenceHandler,
  loginHandler,
} from './auth.controller';

const router = Router();

/**
 * Auth Routes
 * POST /verifications         -> Doğrulama kodu gönder
 * POST /verifications/confirm -> Doğrulama kodunu onayla
 */

/**
 * @openapi
 * /auth/verifications:
 *   post:
 *     summary: Doğrulama kodu gönder
 *     tags: [Auth]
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
 *         description: Kod gönderildi
 *       400:
 *         description: Validation hatası
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
// KAYIT UCU — E-POSTA ANAHTARLI SINIR. Bu uç gerçek e-posta gönderir; kotası
// artık aynı ağdaki başka kullanıcıların trafiğine değil, kendi e-postasına
// yazılır. NAT arkasındaki yeni kullanıcı başkasının kotası yüzünden kayıt
// olamıyordu.
router.post(
  '/verifications',
  verificationCodeLimiter,
  validator(verifyRequestSchema),
  sendVerificationCodeHandler,
);

/**
 * @openapi
 * /auth/verifications/confirm:
 *   post:
 *     summary: Doğrulama kodunu onayla
 *     tags: [Auth]
 *     security: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [email, type, code]
 *             properties:
 *               email:
 *                 type: string
 *                 format: email
 *               type:
 *                 type: string
 *                 enum: [reset-password, signup, pre-verify]
 *               code:
 *                 type: string
 *                 minLength: 4
 *                 maxLength: 4
 *     responses:
 *       200:
 *         description: Doğrulama başarılı
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 data:
 *                   type: object
 *                   properties:
 *                     token:
 *                       type: string
 *       400:
 *         description: Geçersiz kod veya email
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
router.post(
  '/verifications/confirm',
  registrationLimiter,
  validator(confirmVerificationSchema),
  confirmVerificationHandler,
);

/**
 * @openapi
 * /auth/reset-password:
 *   post:
 *     summary: Şifre sıfırla
 *     tags: [Auth]
 *     security: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [email, resetToken, password]
 *             properties:
 *               email:
 *                 type: string
 *                 format: email
 *               resetToken:
 *                 type: string
 *               password:
 *                 type: string
 *                 minLength: 8
 *                 description: En az 1 büyük, 1 küçük, 1 rakam, 1 özel karakter içermeli
 *     responses:
 *       200:
 *         description: Şifre sıfırlandı
 *       400:
 *         description: Geçersiz token veya şifre
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
router.post(
  '/reset-password',
  registrationLimiter,
  validator(resetPasswordSchema),
  resetPasswordHandler,
);

/**
 * @openapi
 * /auth/check-email:
 *   post:
 *     summary: Email kullanılabilirlik kontrolü
 *     tags: [Auth]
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
 *         description: Kontrol sonucu
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 data:
 *                   type: object
 *                   properties:
 *                     exists:
 *                       type: boolean
 */
router.post('/check-email', registrationLimiter, validator(checkEmailSchema), checkEmailHandler);

/**
 * @openapi
 * /auth/check-username:
 *   post:
 *     summary: Kullanıcı adı kullanılabilirlik kontrolü
 *     tags: [Auth]
 *     security: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [username]
 *             properties:
 *               username:
 *                 type: string
 *                 minLength: 3
 *                 maxLength: 30
 *                 pattern: '^[a-zA-Z][a-zA-Z0-9_.]*$'
 *                 description: >-
 *                   Kural POST /users ile aynıdır; burada "müsait" denen isim
 *                   orada da kabul edilir.
 *     responses:
 *       200:
 *         description: Kontrol sonucu
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 data:
 *                   type: object
 *                   properties:
 *                     exists:
 *                       type: boolean
 */
// NOT: bu uçta gövdede e-posta YOKTUR, yani e-posta anahtarlı sınır burada
// kimliği ayırt edemez; IP'ye düşerdi ve düzeltmek istediğimiz NAT kilidini
// kayıt hunisine geri koyardı. Ağ kalkanı (app.ts) bu ucu zaten kapsıyor.
router.post('/check-username', validator(checkUsernameSchema), checkUsernameHandler);

/**
 * @openapi
 * /auth/check-user-existence:
 *   post:
 *     summary: Kullanıcı varlık kontrolü (email ile)
 *     tags: [Auth]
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
 *         description: Kontrol sonucu
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 data:
 *                   type: object
 *                   properties:
 *                     exists:
 *                       type: boolean
 */
router.post(
  '/check-user-existence',
  registrationLimiter,
  validator(checkEmailSchema),
  checkUserExistenceHandler,
);

/**
 * @openapi
 * /auth/login:
 *   post:
 *     summary: Firebase email/password ile giriş yap
 *     tags: [Auth]
 *     security: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [email, password]
 *             properties:
 *               email:
 *                 type: string
 *                 format: email
 *               password:
 *                 type: string
 *     responses:
 *       200:
 *         description: Giriş başarılı
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 data:
 *                   type: object
 *                   properties:
 *                     token:
 *                       type: string
 *                       description: Firebase ID token (JWT)
 *                     userId:
 *                       type: string
 *       400:
 *         description: Geçersiz giriş bilgileri
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
// Giriş kendi kovasındadır: yanlış şifre denemeleri kurtarma yolunu (kod
// isteme / şifre sıfırlama) kapatmamalı.
router.post('/login', loginLimiter, validator(loginSchema), loginHandler);

export default router;
