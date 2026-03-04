"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getPoolByOrderSource = void 0;
const client_1 = require("@prisma/client");
const getPoolByOrderSource = (source) => {
    if (source === client_1.OrderSource.SIGNAL) {
        return 'ACTIVITY';
    }
    return 'MARKET';
};
exports.getPoolByOrderSource = getPoolByOrderSource;
//# sourceMappingURL=wallet.pool-map.js.map