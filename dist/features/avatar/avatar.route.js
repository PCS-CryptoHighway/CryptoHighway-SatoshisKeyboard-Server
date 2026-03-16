"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const avatar_controller_1 = require("./avatar.controller");
const router = (0, express_1.Router)();
/**
 * @openapi
 * /avatars:
 *   get:
 *     summary: Tüm avatarları listele
 *     tags: [Avatar]
 *     security: []
 *     responses:
 *       200:
 *         description: Avatar listesi
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 data:
 *                   type: array
 *                   items:
 *                     type: object
 *                     properties:
 *                       id:
 *                         type: string
 *                       name:
 *                         type: string
 *                       url:
 *                         type: string
 */
router.get('/', avatar_controller_1.getAvatarsHandler);
exports.default = router;
//# sourceMappingURL=avatar.route.js.map