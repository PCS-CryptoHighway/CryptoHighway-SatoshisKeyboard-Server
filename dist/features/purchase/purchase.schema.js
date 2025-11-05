"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createPurhaseCommandSchema = exports.topupPurchaseCommandSchema = exports.itemPurchaseCommandSchema = exports.createPurchaseRequestSchema = void 0;
const zod_1 = require("zod");
const client_1 = require("@prisma/client");
const baseRequestSchema = zod_1.z.object({
    provider: zod_1.z.nativeEnum(client_1.PaymentProvider),
    receipt: zod_1.z.string(),
});
const itemRequestSchema = baseRequestSchema.extend({
    type: zod_1.z.literal(client_1.PurchaseType.ITEM),
    caravanItemId: zod_1.z.string().min(1, 'Invalid Caravan Item ID'),
    topupId: zod_1.z.undefined().optional(), // ITEM ise topupId olmamalı
});
const topupRequestSchema = baseRequestSchema.extend({
    type: zod_1.z.literal(client_1.PurchaseType.TOPUP),
    topupId: zod_1.z.string().min(1, 'Invalid Topup ID'),
    caravanItemId: zod_1.z.undefined().optional(), // TOPUP ise caravanItemId olmamalı
});
exports.createPurchaseRequestSchema = zod_1.z.object({
    body: zod_1.z.discriminatedUnion('type', [itemRequestSchema, topupRequestSchema]),
});
// --- COMMAND ŞEMASI (Servis Katmanı için) ---
const baseCommandSchema = zod_1.z.object({
    userId: zod_1.z.string(),
    provider: zod_1.z.nativeEnum(client_1.PaymentProvider),
    receipt: zod_1.z.string(),
});
exports.itemPurchaseCommandSchema = baseCommandSchema.extend({
    type: zod_1.z.literal(client_1.PurchaseType.ITEM),
    caravanItemId: zod_1.z.string(),
});
exports.topupPurchaseCommandSchema = baseCommandSchema.extend({
    type: zod_1.z.literal(client_1.PurchaseType.TOPUP),
    topupId: zod_1.z.string(),
});
exports.createPurhaseCommandSchema = zod_1.z.discriminatedUnion('type', [
    exports.itemPurchaseCommandSchema,
    exports.topupPurchaseCommandSchema,
]);
//# sourceMappingURL=purchase.schema.js.map