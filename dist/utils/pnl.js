"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.logTrackedPositionCount = exports.calculatePnL = void 0;
const client_1 = require("@prisma/client");
const logger_1 = __importDefault(require("../core/config/logger"));
const calculatePnL = (pos, currentPrice) => {
    const positionSize = pos.marginUsd.times(pos.leverage).div(pos.entryPrice);
    let pnl;
    if (pos.side === client_1.PositionSide.LONG) {
        pnl = currentPrice.minus(pos.entryPrice).times(positionSize);
    }
    else {
        pnl = pos.entryPrice.minus(currentPrice).times(positionSize);
    }
    return pnl;
};
exports.calculatePnL = calculatePnL;
const logTrackedPositionCount = (openPositions) => {
    let count = 0;
    openPositions.forEach(positions => {
        count += positions.length;
    });
    logger_1.default.info(`[PositionWorker] Currently tracking ${count} open positions across ${openPositions.size} symbols.`);
};
exports.logTrackedPositionCount = logTrackedPositionCount;
//# sourceMappingURL=pnl.js.map