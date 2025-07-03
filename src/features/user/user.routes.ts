import { Router } from 'express';
import { createUserHandler, getAuthUserHandler } from './user.controller';
import { validator } from '../../core/middlewares/validator';
import { createUserSchema } from './user.schema';

/**
 * @openapi
 * /users:
 *   post:
 *     summary: Yeni kullanıcı oluşturur
 *     tags:
 *       - User
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - platform
 *               - username
 *             properties:
 *               platform:
 *                 type: string
 *                 enum: [IOS, ANDROID]
 *                 example: IOS
 *               username:
 *                 type: string
 *                 example: johndoe_123
 *               avatarUrl:
 *                 type: string
 *                 format: url
 *                 example: "https://cdn.domain.com/avatars/123.png"
 *     responses:
 *       201:
 *         description: Kullanıcı başarıyla oluşturuldu
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 user:
 *                   type: object
 *                   properties:
 *                     id:
 *                       type: string
 *                       example: "u_1h23asd90"
 *                     email:
 *                       type: string
 *                       example: "user@example.com"
 *                     provider:
 *                       type: string
 *                       enum: [GOOGLE, FACEBOOK, EMAIL]
 *                       example: "GOOGLE"
 *                     platform:
 *                       type: string
 *                       enum: [IOS, ANDROID]
 *                       example: "IOS"
 *                     username:
 *                       type: string
 *                       example: "johndoe_123"
 *                     avatarUrl:
 *                       type: string
 *                       format: url
 *                       example: "https://cdn.domain.com/avatars/123.png"
 *                     isVerified:
 *                       type: boolean
 *                       example: true
 *       400:
 *         description: Geçersiz istek, validation hatası
 *       401:
 *         description: Kimlik doğrulama başarısız
 *       409:
 *         description: Kullanıcı zaten mevcut
 *       500:
 *         description: Sunucu hatası
 *
 * /users/me:
 *   get:
 *     summary: Giriş yapan kullanıcının bilgisini getirir
 *     tags:
 *       - User
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Kullanıcı bilgileri
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 user:
 *                   type: object
 *                   properties:
 *                     id:
 *                       type: string
 *                       example: "u_1h23asd90"
 *                     email:
 *                       type: string
 *                       example: "user@example.com"
 *                     provider:
 *                       type: string
 *                       enum: [GOOGLE, FACEBOOK, EMAIL]
 *                       example: "GOOGLE"
 *                     platform:
 *                       type: string
 *                       enum: [IOS, ANDROID]
 *                       example: "IOS"
 *                     username:
 *                       type: string
 *                       example: "johndoe_123"
 *                     avatarUrl:
 *                       type: string
 *                       format: url
 *                       example: "https://cdn.domain.com/avatars/123.png"
 *                     isVerified:
 *                       type: boolean
 *                       example: true
 *       401:
 *         description: Kimlik doğrulama başarısız
 *       404:
 *         description: Kullanıcı bulunamadı
 *       500:
 *         description: Sunucu hatası
 */

const router = Router();

router.post('/', validator(createUserSchema), createUserHandler);
router.get('/me', getAuthUserHandler);

export default router;
