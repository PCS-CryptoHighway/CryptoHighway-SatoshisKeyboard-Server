"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.restoreSubscriptionRequestSchema = void 0;
const zod_1 = require("zod");
exports.restoreSubscriptionRequestSchema = zod_1.z.object({
    body: zod_1.z.object({
        purchaseToken: zod_1.z.string().min(1, 'Purchase token is required'),
        productId: zod_1.z.string().min(1, 'Product ID is required'),
    }),
});
//# sourceMappingURL=subscription-restore.schema.js.map