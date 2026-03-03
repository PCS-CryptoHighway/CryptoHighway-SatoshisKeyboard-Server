"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.poolTransferHandler = exports.setDistributionHandler = exports.setWalletModeHandler = exports.linkSolanaWalletHandler = exports.createSolanaChallengeHandler = void 0;
const wallet_service_1 = require("./wallet.service");
const db_1 = __importDefault(require("../../core/config/db"));
const createSolanaChallengeHandler = async (req, res, next) => {
    try {
        const { publicKey } = req.body;
        const challenge = await (0, wallet_service_1.createSolanaChallenge)({
            userId: req.user.uid,
            publicKey,
        });
        res.status(201).json({ data: challenge });
    }
    catch (error) {
        next(error);
    }
};
exports.createSolanaChallengeHandler = createSolanaChallengeHandler;
const linkSolanaWalletHandler = async (req, res, next) => {
    try {
        const { publicKey, signature, challengeId, provider } = req.body;
        const result = await (0, wallet_service_1.linkSolanaWallet)({
            userId: req.user.uid,
            publicKey,
            signature,
            challengeId,
            provider,
        });
        res.status(200).json({ data: result });
    }
    catch (error) {
        next(error);
    }
};
exports.linkSolanaWalletHandler = linkSolanaWalletHandler;
const setWalletModeHandler = async (req, res, next) => {
    try {
        const { mode, distributionType } = req.body;
        const result = await (0, wallet_service_1.setWalletMode)(req.user.uid, mode, distributionType);
        res.status(200).json({ data: result });
    }
    catch (error) {
        next(error);
    }
};
exports.setWalletModeHandler = setWalletModeHandler;
const setDistributionHandler = async (req, res, next) => {
    try {
        const { distributions } = req.body;
        const result = await (0, wallet_service_1.setDistribution)(req.user.uid, distributions);
        res.status(200).json({ data: result });
    }
    catch (error) {
        next(error);
    }
};
exports.setDistributionHandler = setDistributionHandler;
const poolTransferHandler = async (req, res, next) => {
    try {
        const { amount, fromPool, toPool } = req.body;
        const result = await db_1.default.$transaction(async (tx) => {
            return (0, wallet_service_1.transferBetweenPools)(tx, {
                userId: req.user.uid,
                amount,
                fromPool,
                toPool,
            });
        });
        res.status(200).json({ data: result });
    }
    catch (error) {
        next(error);
    }
};
exports.poolTransferHandler = poolTransferHandler;
//# sourceMappingURL=wallet.controller.js.map