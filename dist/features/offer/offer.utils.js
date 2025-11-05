"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.isCoin = exports.isIngame = void 0;
exports.debitIngameBalance = debitIngameBalance;
exports.creditIngameBalance = creditIngameBalance;
const client_1 = require("@prisma/client");
const error_1 = require("../../core/types/error");
const isIngame = (c) => c === 'USD' || c === 'PCS';
exports.isIngame = isIngame;
const isCoin = (c) => c === 'USDT' || c === 'PIX';
exports.isCoin = isCoin;
async function debitIngameBalance(tx, userId, currency, amount) {
    const col = currency === 'USD' ? 'usdBalance' : 'pcsBalance';
    const res = await tx.$queryRaw `
    UPDATE "Wallet"
    SET "${client_1.Prisma.raw(col)}" = "${client_1.Prisma.raw(col)}" - ${amount}
    WHERE "userId" = ${userId} AND "${client_1.Prisma.raw(col)}" >= ${amount}
    RETURNING "id"
  `;
    if (res.length === 0) {
        throw new error_1.HttpError(409, `Insufficient ${currency} balance`);
    }
}
async function creditIngameBalance(tx, userId, currency, amount) {
    const col = currency === 'USD' ? 'usdBalance' : 'pcsBalance';
    const res = await tx.$queryRaw `
    UPDATE "Wallet"
    SET "${client_1.Prisma.raw(col)}" = "${client_1.Prisma.raw(col)}" + ${amount}
    WHERE "userId" = ${userId}
    RETURNING "id"
  `;
    if (res.length === 0) {
        throw new error_1.HttpError(404, 'Wallet not found for credit');
    }
}
//# sourceMappingURL=offer.utils.js.map