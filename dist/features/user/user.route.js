"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const user_controller_1 = require("./user.controller");
const validator_1 = require("../../core/middlewares/validator");
const user_schema_1 = require("./user.schema");
const user_store_route_1 = __importDefault(require("./store/user.store.route"));
const user_item_route_1 = __importDefault(require("./item/user.item.route"));
const user_notification_route_1 = __importDefault(require("./notification/user.notification.route"));
const permission_1 = require("../../core/middlewares/permission");
const router = (0, express_1.Router)();
/**
 * @openapi
 * /users:
 *   post:
 *     summary: Kullanıcı oluştur
 *     tags: [User]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [email, username]
 *             properties:
 *               email:
 *                 type: string
 *                 format: email
 *               username:
 *                 type: string
 *               password:
 *                 type: string
 *               avatarId:
 *                 type: string
 *     responses:
 *       201:
 *         description: Kullanıcı oluşturuldu
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 *       400:
 *         description: Validation hatası
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *   get:
 *     summary: Kullanıcıları listele (Admin)
 *     tags: [User]
 *     parameters:
 *       - $ref: '#/components/parameters/PageParam'
 *       - $ref: '#/components/parameters/SizeParam'
 *       - $ref: '#/components/parameters/CursorParam'
 *       - $ref: '#/components/parameters/LimitParam'
 *       - $ref: '#/components/parameters/SearchParam'
 *       - $ref: '#/components/parameters/SortParam'
 *     responses:
 *       200:
 *         description: Kullanıcı listesi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ListResponse'
 */
router.post('/', (0, validator_1.validator)(user_schema_1.createUserSchema), user_controller_1.createUserHandler);
/**
 * @openapi
 * /users/{id}:
 *   get:
 *     summary: Kullanıcı getir
 *     tags: [User]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Kullanıcı bilgisi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 *       404:
 *         description: Bulunamadı
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *   put:
 *     summary: Kullanıcı güncelle
 *     tags: [User]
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
 *               username:
 *                 type: string
 *               avatarId:
 *                 type: string
 *               bio:
 *                 type: string
 *     responses:
 *       200:
 *         description: Güncellendi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 *   delete:
 *     summary: Kullanıcı sil
 *     tags: [User]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Silindi
 */
router.get('/:id', (0, permission_1.requirePermission)('user/READ', ['USER']), user_controller_1.getUserHandler);
router.put('/:id', (0, validator_1.validator)(user_schema_1.updateUserSchema), (0, permission_1.requirePermission)('user/UPDATE', ['USER']), user_controller_1.updateUserHandler);
router.delete('/:id', (0, permission_1.requirePermission)('user/DELETE', ['USER']), user_controller_1.deleteUserHandler);
/**
 * @openapi
 * /users/{id}/memory-core:
 *   get:
 *     summary: Kullanıcı cüzdanı getir
 *     tags: [User]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Cüzdan bilgisi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.get('/:id/memory-core', (0, permission_1.requirePermission)('user/READ', ['USER']), user_controller_1.getUserMemoryCoreHandler);
/**
 * @openapi
 * /users/{id}/subscriptions/active:
 *   get:
 *     summary: Kullanıcının aktif aboneliği
 *     tags: [User]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Aktif abonelik
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.get('/:id/subscriptions/active', (0, permission_1.requirePermission)('user/READ', ['USER']), user_controller_1.getUserActiveSubscriptionHandler);
/**
 * @openapi
 * /users/{id}/subscriptions:
 *   get:
 *     summary: Kullanıcının tüm abonelikleri
 *     tags: [User]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Abonelik listesi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.get('/:id/subscriptions', (0, permission_1.requirePermission)('user/READ', ['USER']), user_controller_1.getUserSubscriptionsHandler);
router.get('/', (0, permission_1.requirePermission)('user/READ'), user_controller_1.listUsersHandler);
router.use('/:id/store', (0, permission_1.requirePermission)('user/READ', ['USER']), user_store_route_1.default);
router.use('/:id/items', (0, permission_1.requirePermission)('user/READ', ['USER']), user_item_route_1.default);
router.use('/:id/notifications', (0, permission_1.requirePermission)('user/READ', ['USER']), user_notification_route_1.default);
//TODO: change-email, change-password için endpointler
exports.default = router;
//# sourceMappingURL=user.route.js.map