"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.categoryIncludeFetchers = void 0;
const category_service_1 = require("./category.service");
exports.categoryIncludeFetchers = {
    items: async (category) => {
        return await (0, category_service_1.getCategoryItems)(category.id);
    },
};
//# sourceMappingURL=category.fetchers.js.map