"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const refundController = __importStar(require("./refund.controller"));
const auth_1 = require("../../core/middlewares/auth");
const router = (0, express_1.Router)();
// Admin routes (requires authentication)
/**
 * @openapi
 * /refund/process:
 *   post:
 *     summary: İade işlemi başlat (Admin)
 *     tags: [Refund]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               purchaseId:
 *                 type: string
 *               reason:
 *                 type: string
 *     responses:
 *       200:
 *         description: İade işlendi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 *       401:
 *         description: Yetkisiz
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
router.post('/process', auth_1.authenticator, refundController.processRefund);
/**
 * @openapi
 * /refund/list:
 *   get:
 *     summary: İade listesi (Admin)
 *     tags: [Refund]
 *     responses:
 *       200:
 *         description: İade listesi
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
router.get('/list', auth_1.authenticator, refundController.listRefunds);
/**
 * @openapi
 * /refund/{id}:
 *   get:
 *     summary: İade detayı getir (Admin)
 *     tags: [Refund]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: İade detayı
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
 */
router.get('/:id', auth_1.authenticator, refundController.getRefund);
// Google Play RTDN Webhook (no auth - Pub/Sub uses service account)
// IMPORTANT: Bu endpoint için IP whitelist veya signature verification eklenebilir
/**
 * @openapi
 * /refund/webhook/google:
 *   post:
 *     summary: Google Play RTDN webhook
 *     tags: [Refund]
 *     security: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               message:
 *                 type: object
 *               subscription:
 *                 type: string
 *     responses:
 *       200:
 *         description: Webhook işlendi
 */
router.post('/webhook/google', refundController.handleGoogleWebhook);
exports.default = router;
//# sourceMappingURL=refund.route.js.map