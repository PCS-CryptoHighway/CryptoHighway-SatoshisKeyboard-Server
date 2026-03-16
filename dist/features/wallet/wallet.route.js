"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const validator_1 = require("../../core/middlewares/validator");
const wallet_schema_1 = require("./wallet.schema");
const wallet_controller_1 = require("./wallet.controller");
const router = (0, express_1.Router)();
// Solana Wallet
/**
 * @openapi
 * /wallets/solana/challenge:
 *   post:
 *     summary: Solana cüzdan doğrulama mesajı oluştur
 *     tags: [Wallet]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [walletAddress]
 *             properties:
 *               walletAddress:
 *                 type: string
 *     responses:
 *       200:
 *         description: Doğrulama mesajı
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 data:
 *                   type: object
 *                   properties:
 *                     message:
 *                       type: string
 *                     nonce:
 *                       type: string
 */
router.post('/solana/challenge', (0, validator_1.validator)(wallet_schema_1.createSolanaChallengeRequestSchema), wallet_controller_1.createSolanaChallengeHandler);
/**
 * @openapi
 * /wallets/solana/link:
 *   post:
 *     summary: Solana cüzdanı hesaba bağla
 *     tags: [Wallet]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [walletAddress, signature]
 *             properties:
 *               walletAddress:
 *                 type: string
 *               signature:
 *                 type: string
 *     responses:
 *       200:
 *         description: Cüzdan bağlandı
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.post('/solana/link', (0, validator_1.validator)(wallet_schema_1.linkSolanaWalletRequestSchema), wallet_controller_1.linkSolanaWalletHandler);
// Pool System
/**
 * @openapi
 * /wallets/mode:
 *   patch:
 *     summary: Cüzdan modunu ayarla
 *     tags: [Wallet]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [mode]
 *             properties:
 *               mode:
 *                 type: string
 *                 enum: [pool, direct]
 *     responses:
 *       200:
 *         description: Mod güncellendi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.patch('/mode', (0, validator_1.validator)(wallet_schema_1.setWalletModeRequestSchema), wallet_controller_1.setWalletModeHandler);
/**
 * @openapi
 * /wallets/distribution:
 *   put:
 *     summary: Dağıtım konfigürasyonu ayarla
 *     tags: [Wallet]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               distributions:
 *                 type: array
 *                 items:
 *                   type: object
 *     responses:
 *       200:
 *         description: Dağıtım güncellendi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.put('/distribution', (0, validator_1.validator)(wallet_schema_1.setDistributionRequestSchema), wallet_controller_1.setDistributionHandler);
/**
 * @openapi
 * /wallets/pool-transfer:
 *   post:
 *     summary: Havuzlar arası transfer
 *     tags: [Wallet]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [fromPool, toPool, amount]
 *             properties:
 *               fromPool:
 *                 type: string
 *               toPool:
 *                 type: string
 *               amount:
 *                 type: number
 *     responses:
 *       200:
 *         description: Transfer tamamlandı
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.post('/pool-transfer', (0, validator_1.validator)(wallet_schema_1.poolTransferRequestSchema), wallet_controller_1.poolTransferHandler);
exports.default = router;
//# sourceMappingURL=wallet.route.js.map