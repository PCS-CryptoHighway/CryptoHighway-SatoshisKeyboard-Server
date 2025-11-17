"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.googleWebhookSchema = exports.appleWebhookSchema = void 0;
const zod_1 = require("zod");
exports.appleWebhookSchema = zod_1.z.object({
    body: zod_1.z.object({
        signedPayload: zod_1.z.string().min(1),
    }),
});
exports.googleWebhookSchema = zod_1.z.object({
    body: zod_1.z.object({
        message: zod_1.z.object({
            data: zod_1.z.string().min(1),
            messageId: zod_1.z.string().optional(),
            publishTime: zod_1.z.string().optional(),
        }),
        subscription: zod_1.z.string().optional(),
    }),
});
//# sourceMappingURL=subscription.schema.js.map