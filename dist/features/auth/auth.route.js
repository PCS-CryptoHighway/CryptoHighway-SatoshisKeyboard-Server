"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const validator_1 = require("../../core/middlewares/validator");
const auth_schema_1 = require("./auth.schema");
const auth_controller_1 = require("./auth.controller");
const router = (0, express_1.Router)();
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
router.post('/verifications', (0, validator_1.validator)(auth_schema_1.verifyRequestSchema), auth_controller_1.sendVerificationCodeHandler);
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
router.post('/verifications/confirm', (0, validator_1.validator)(auth_schema_1.confirmVerificationSchema), auth_controller_1.confirmVerificationHandler);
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
router.post('/reset-password', (0, validator_1.validator)(auth_schema_1.resetPasswordSchema), auth_controller_1.resetPasswordHandler);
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
router.post('/check-email', (0, validator_1.validator)(auth_schema_1.checkEmailSchema), auth_controller_1.checkEmailHandler);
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
 *                 maxLength: 32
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
router.post('/check-username', (0, validator_1.validator)(auth_schema_1.checkUsernameSchema), auth_controller_1.checkUsernameHandler);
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
router.post('/check-user-existence', (0, validator_1.validator)(auth_schema_1.checkEmailSchema), auth_controller_1.checkUserExistenceHandler);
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
router.post('/login', (0, validator_1.validator)(auth_schema_1.loginSchema), auth_controller_1.loginHandler);
exports.default = router;
//# sourceMappingURL=auth.route.js.map