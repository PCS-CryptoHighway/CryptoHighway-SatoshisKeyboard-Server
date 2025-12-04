"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.click = void 0;
const db_1 = __importDefault(require("../../core/config/db"));
const wallet_service_1 = require("../wallet/wallet.service");
const error_1 = require("../../core/types/error");
const problems_1 = require("../../utils/problems");
const click = async (userId) => {
    try {
        await db_1.default.$transaction(async (tx) => {
            await (0, wallet_service_1.depositFunds)(tx, {
                userId,
                amount: 1,
                currency: 'USD',
            });
        });
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Click');
    }
};
exports.click = click;
//# sourceMappingURL=click.service.js.map