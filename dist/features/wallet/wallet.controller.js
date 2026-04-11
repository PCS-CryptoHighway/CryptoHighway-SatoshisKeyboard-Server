"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.setStrategyModeHandler = exports.poolTransferHandler = exports.setDistributionHandler = exports.setWalletModeHandler = void 0;
const wallet_service_1 = require("./wallet.service");
const db_1 = __importDefault(require("../../core/config/db"));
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
/**
 * Sets the wallet strategy mode (Barbell Toggle).
 * BARBELL = manual trading enabled with 10% risk cap.
 * MISSION_FOLLOW = manual trading disabled, signals only.
 */
const setStrategyModeHandler = async (req, res, next) => {
    try {
        const { mode } = req.body;
        const result = await (0, wallet_service_1.setStrategyMode)(req.user.uid, mode);
        res.status(200).json({ data: result });
    }
    catch (error) {
        next(error);
    }
};
exports.setStrategyModeHandler = setStrategyModeHandler;
//# sourceMappingURL=wallet.controller.js.map