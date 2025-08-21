import { Router } from 'express';
import {
  createAuthUserHandler,
  createUserWalletHandler,
  deleteAuthUserHandler,
  getAuthUserHandler,
  getUserItemsHandler,
  getUserWalletHandler,
  updateAuthUserHandler,
  updateUserWalletHandler,
} from './user-me.controller';
import { validator } from '../../core/middlewares/validator';
import { createUserSchema, updateUserSchema } from './user-me.schema';
import { createWalletRequestSchema, updateWalletRequestSchema } from '../wallet/wallet.schema';
import { listItemRequestSchema } from '../../core/types/schema';

/**
 * @openapi
 * /users/me:
 *   post:
 *     summary: Yeni kullanıcı oluşturur
 *     tags: [User]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/CreateUserBody'
 *     responses:
 *       201:
 *         description: Kullanıcı başarıyla oluşturuldu
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 user:
 *                   $ref: '#/components/schemas/User'
 *       400:
 *         description: Geçersiz istek, validation hatası
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *             examples:
 *               ValidationError:
 *                 value:
 *                   status: error
 *                   message: "username: must be at least 3 characters"
 *                   details:
 *                     errors:
 *                       - path: [username]
 *                         message: "must be at least 3 characters"
 *       401:
 *         description: Kimlik doğrulama başarısız
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *             examples:
 *               Unauthorized:
 *                 value:
 *                   status: error
 *                   message: "Unauthorized"
 *       409:
 *         description: Kullanıcı zaten mevcut
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *             examples:
 *               AlreadyExists:
 *                 value:
 *                   status: error
 *                   message: "User already exists"
 *       500:
 *         description: Sunucu hatası
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *             examples:
 *               InternalError:
 *                 value:
 *                   status: error
 *                   message: "Internal server error"
 *
 *   get:
 *     summary: Giriş yapan kullanıcının bilgisini getirir
 *     tags: [User]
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
 *                   $ref: '#/components/schemas/User'
 *       401:
 *         description: Kimlik doğrulama başarısız
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       404:
 *         description: Kullanıcı bulunamadı
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *             examples:
 *               NotFound:
 *                 value:
 *                   status: error
 *                   message: "User not found"
 *       500:
 *         description: Sunucu hatası
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *
 *   put:
 *     summary: Kullanıcı profilini günceller
 *     tags: [User]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/UpdateUserBody'
 *     responses:
 *       201:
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
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       401:
 *         description: Kimlik doğrulama başarısız
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       404:
 *         description: Kullanıcı bulunamadı
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       500:
 *         description: Sunucu hatası
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *
 *   delete:
 *     summary: Giriş yapan kullanıcının hesabını siler
 *     tags: [User]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       204:
 *         description: Kullanıcı hesabı başarıyla silindi
 *       401:
 *         description: Kimlik doğrulama başarısız
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       404:
 *         description: Kullanıcı bulunamadı
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       500:
 *         description: Sunucu hatası
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *
 * components:
 *   schemas:
 *     CreateUserBody:
 *       type: object
 *       required:
 *         - username
 *         - platform
 *       properties:
 *         username:
 *           type: string
 *           minLength: 3
 *           maxLength: 30
 *           pattern: '^[a-zA-Z][a-zA-Z0-9_.]*$'
 *           example: "johndoe_123"
 *         platform:
 *           type: string
 *           enum: [IOS, ANDROID, WEB]
 *           example: "IOS"
 *         avatarUrl:
 *           type: string
 *           format: url
 *           example: "https://cdn.domain.com/avatars/123.png"
 *     UpdateUserBody:
 *       type: object
 *       properties:
 *         avatarUrl:
 *           type: string
 *           format: url
 *           example: "https://cdn.domain.com/avatars/987.png"
 *     User:
 *       type: object
 *       properties:
 *         id:
 *           type: string
 *           example: "u_1h23asd90"
 *         username:
 *           type: string
 *           example: "johndoe_123"
 *         email:
 *           type: string
 *           example: "user@example.com"
 *         createdAt:
 *           type: string
 *           format: date-time
 *           example: "2024-07-22T18:34:00.000Z"
 *         updatedAt:
 *           type: string
 *           format: date-time
 *           example: "2024-07-22T18:34:00.000Z"
 *         lastLoginAt:
 *           type: string
 *           format: date-time
 *           example: "2024-07-22T18:34:00.000Z"
 *         identities:
 *           type: object
 *           additionalProperties:
 *             type: array
 *             items:
 *               type: string
 *           example: { "google.com": ["google_uid"] }
 *         provider:
 *           type: string
 *           example: "google.com"
 *         platform:
 *           type: string
 *           enum: [IOS, ANDROID, WEB]
 *           example: "IOS"
 *         avatarUrl:
 *           type: string
 *           format: url
 *           nullable: true
 *           example: "https://cdn.domain.com/avatars/123.png"
 *         status:
 *           type: string
 *           enum: [ACTIVE, INACTIVE]
 *           example: "ACTIVE"
 *         isVerified:
 *           type: boolean
 *           example: true
 *     Error:
 *       type: object
 *       properties:
 *         status:
 *           type: string
 *           example: error
 *         message:
 *           type: string
 *           example: "username: must be at least 3 characters"
 *         details:
 *           type: object
 *           nullable: true
 *           example: { errors: [ { path: ["username"], message: "must be at least 3 characters" } ] }
 */
const router = Router();

router.post('/me', validator(createUserSchema), createAuthUserHandler);
router.get('/me', getAuthUserHandler);
router.put('/me', validator(updateUserSchema), updateAuthUserHandler);
router.delete('/me', deleteAuthUserHandler);
router.get('/me/items', validator(listItemRequestSchema), getUserItemsHandler);
router.get('/me/wallet', getUserWalletHandler);
router.post('/me/wallet', validator(createWalletRequestSchema), createUserWalletHandler);
router.put('/me/wallet', validator(updateWalletRequestSchema), updateUserWalletHandler);

//TODO: change-email, change-password için endpointler, wallet için post ve get endpointleri

export default router;
