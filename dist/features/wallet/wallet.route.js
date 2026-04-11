"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const validator_1 = require("../../core/middlewares/validator");
const wallet_schema_1 = require("./wallet.schema");
const wallet_controller_1 = require("./wallet.controller");
const router = (0, express_1.Router)();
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
// Strategy Mode (Barbell Toggle)
/**
 * @openapi
 * /wallets/strategy-mode:
 *   patch:
 *     summary: Barbell Strategy toggle
 *     description: |
 *       BARBELL (ON) = Manual trading enabled with 10% risk cap.
 *       MISSION_FOLLOW (OFF) = Manual trading disabled, auto-closes open market positions.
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
 *                 enum: [BARBELL, MISSION_FOLLOW]
 *     responses:
 *       200:
 *         description: Strategy mode updated
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.patch('/strategy-mode', (0, validator_1.validator)(wallet_schema_1.setStrategyModeRequestSchema), wallet_controller_1.setStrategyModeHandler);
exports.default = router;
//# sourceMappingURL=wallet.route.js.map