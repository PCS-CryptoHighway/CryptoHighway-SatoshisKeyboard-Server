"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createStoreSaleCommandSchema = void 0;
const zod_1 = require("zod");
exports.createStoreSaleCommandSchema = zod_1.z.object({
    sellerId: zod_1.z.string(),
    buyerId: zod_1.z.string(),
    storeItemId: zod_1.z.string(),
});
//# sourceMappingURL=store.sale.schema.js.map