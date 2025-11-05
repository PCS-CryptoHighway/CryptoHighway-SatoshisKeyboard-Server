"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.linkSolanaWalletHandler = exports.createSolanaChallengeHandler = void 0;
const wallet_service_1 = require("./wallet.service");
const createSolanaChallengeHandler = async (req, res, next) => {
    try {
        const { publicKey } = req.body;
        const command = {
            userId: req.user?.uid,
            publicKey,
        };
        const challenge = await (0, wallet_service_1.createSolanaChallenge)(command);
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
        const command = {
            userId: req.user?.uid,
            publicKey,
            signature,
            challengeId,
            provider,
        };
        const result = await (0, wallet_service_1.linkSolanaWallet)(command);
        res.status(200).json({ data: result });
    }
    catch (error) {
        next(error);
    }
};
exports.linkSolanaWalletHandler = linkSolanaWalletHandler;
//# sourceMappingURL=wallet.controller.js.map