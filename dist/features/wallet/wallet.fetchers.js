"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.walletIncludeFetchers = void 0;
const user_service_1 = require("../user/user.service");
exports.walletIncludeFetchers = {
    user: async (wallet) => {
        return (await (0, user_service_1.getUser)(wallet.userId)).data;
    },
};
//# sourceMappingURL=wallet.fetchers.js.map