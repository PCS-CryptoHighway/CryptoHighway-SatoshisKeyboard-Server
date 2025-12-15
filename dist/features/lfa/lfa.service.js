"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.submitLfaScore = exports.claimLfa = void 0;
const db_1 = __importDefault(require("../../core/config/db"));
const error_1 = require("../../core/types/error");
const problems_1 = require("../../utils/problems");
const validate_1 = require("../../utils/validate");
const wallet_service_1 = require("../wallet/wallet.service");
const lfa_schema_1 = require("./lfa.schema");
const leaderboard_queue_1 = require("../leaderboard/leaderboard.queue");
const claimLfa = async (cmd) => {
    try {
        const parsed = (0, validate_1.validate)(lfa_schema_1.lfaClaimCommandSchema, cmd);
        const { userId, combo } = parsed;
        await db_1.default.$transaction(async (tx) => {
            await (0, wallet_service_1.depositFunds)(tx, {
                userId: userId,
                amount: combo,
                currency: 'USD',
            });
        });
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Lfa');
    }
};
exports.claimLfa = claimLfa;
const submitLfaScore = async (cmd) => {
    try {
        const parsed = (0, validate_1.validate)(lfa_schema_1.lfaSubmitScoreCommandSchema, cmd);
        const { userId, score } = parsed;
        const scoredAt = new Date();
        await leaderboard_queue_1.leaderboardQueue.add('entry', {
            kind: 'LFA',
            userId,
            score,
            scoredAt: scoredAt.toISOString(),
        });
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Lfa');
    }
};
exports.submitLfaScore = submitLfaScore;
//# sourceMappingURL=lfa.service.js.map