"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.purchaseSubscriptionRequestSchema = void 0;
const zod_1 = require("zod");
const client_1 = require("@prisma/client");
exports.purchaseSubscriptionRequestSchema = zod_1.z.object({
    body: zod_1.z.object({
        storeProductId: zod_1.z.string().min(1, 'Store product ID is required'),
        receipt: zod_1.z.string().min(1, 'Receipt is required'),
        provider: zod_1.z.nativeEnum(client_1.PaymentProvider),
    }),
});
//# sourceMappingURL=subscription-purchase.schema.js.map