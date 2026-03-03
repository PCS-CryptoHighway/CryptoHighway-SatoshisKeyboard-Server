"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const validator_1 = require("../../core/middlewares/validator");
const wallet_schema_1 = require("./wallet.schema");
const wallet_controller_1 = require("./wallet.controller");
const router = (0, express_1.Router)();
// Solana Wallet
router.post('/solana/challenge', (0, validator_1.validator)(wallet_schema_1.createSolanaChallengeRequestSchema), wallet_controller_1.createSolanaChallengeHandler);
router.post('/solana/link', (0, validator_1.validator)(wallet_schema_1.linkSolanaWalletRequestSchema), wallet_controller_1.linkSolanaWalletHandler);
// Pool System
router.patch('/mode', (0, validator_1.validator)(wallet_schema_1.setWalletModeRequestSchema), wallet_controller_1.setWalletModeHandler);
router.put('/distribution', (0, validator_1.validator)(wallet_schema_1.setDistributionRequestSchema), wallet_controller_1.setDistributionHandler);
router.post('/pool-transfer', (0, validator_1.validator)(wallet_schema_1.poolTransferRequestSchema), wallet_controller_1.poolTransferHandler);
exports.default = router;
//# sourceMappingURL=wallet.route.js.map