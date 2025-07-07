import { Router } from 'express';
import {
  createAuthUserHandler,
  deleteAuthUserHandler,
  getAuthUserHandler,
  updateAuthUserHandler,
} from './user.controller';
import { validator } from '../../core/middlewares/validator';
import { createUserSchema, updateUserSchema } from './user.schema';

/**
 * @openapi
 * /users/me:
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
 *   put:
 *     summary: Kullanıcı profilini günceller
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
 *             properties:
 *               avatarUrl:
 *                 type: string
 *                 format: url
 *                 example: "https://cdn.domain.com/avatars/987.png"
 *     responses:
 *       200:
 *         description: Kullanıcı başarıyla güncellendi
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 user:
 *                   $ref: '#/components/schemas/User'
 *       400:
 *         description: Geçersiz istek, validation hatası
 *       401:
 *         description: Kimlik doğrulama başarısız
 *       404:
 *         description: Kullanıcı bulunamadı
 *       500:
 *         description: Sunucu hatası
 * delete:
 *     summary: Giriş yapan kullanıcının hesabını siler
 *     tags:
 *       - User
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Kullanıcı hesabı başarıyla silindi
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 message:
 *                   type: string
 *                   example: Kullanıcı hesabı silindi
 *       401:
 *         description: Kimlik doğrulama başarısız
 *       404:
 *         description: Kullanıcı bulunamadı
 *       500:
 *         description: Sunucu hatası
 */

const router = Router();

router.post('/', validator(createUserSchema), createAuthUserHandler);
router.get('/', getAuthUserHandler);
router.put('/', validator(updateUserSchema), updateAuthUserHandler);
router.delete('/', deleteAuthUserHandler);

// TODO: PUT /users/me için testler yazılacak
// TODO: /users/me/verification enpointi yazılacak -> jwt ile maili alıp code gönderilecek (transporter ile) cachede tutulacak (3dk olabilir), provider mail olmak zorunda değil google hesabına da kod göndertmek isteyebiliriz, geriye statüs dönsek yeter
// TODO: /users/me/confirmation enpointi yazılacak -> jwt ile maili al, cacheden code ile requestten code karşılaştır geriye status dön
// TODO: DELETE /users/me testleri yazılacak

export default router;
