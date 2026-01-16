"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.BotStrategy = exports.DEFAULT_BOT_CONFIG = void 0;
const client_1 = require("@prisma/client");
Object.defineProperty(exports, "BotStrategy", { enumerable: true, get: function () { return client_1.BotStrategy; } });
/**
 * Default bot configuration
 */
exports.DEFAULT_BOT_CONFIG = {
    minQuantity: 1,
    maxQuantity: 10,
    minUsdBalance: 100,
    priceDeviation: 0.05, // 5%
    marketOrderProbability: 0.3, // 30% market, 70% limit
};
//# sourceMappingURL=bot.types.js.map