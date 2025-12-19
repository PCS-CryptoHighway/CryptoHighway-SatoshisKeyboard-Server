"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.itemIncludeFetchers = void 0;
const game_service_1 = require("../game/game.service");
const category_service_1 = require("../category/category.service");
exports.itemIncludeFetchers = {
    game: async (item) => {
        return await (0, game_service_1.getGame)(item.gameId ?? '');
    },
    category: async (item) => {
        return await (0, category_service_1.getCategory)(item.categoryId ?? '');
    },
};
//# sourceMappingURL=item.fetchers.js.map