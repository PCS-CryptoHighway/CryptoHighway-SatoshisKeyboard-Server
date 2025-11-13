"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.createManyNotificationDeliveriesCommandSchema = exports.createNotificationDeliveryCommandSchema = void 0;
const client_1 = require("@prisma/client");
const zod_1 = __importDefault(require("zod"));
const zod_2 = require("../../../utils/zod");
exports.createNotificationDeliveryCommandSchema = zod_1.default.object({
    title: zod_1.default.string().min(1),
    body: zod_1.default.string().min(1),
    deviceTokenId: zod_1.default.string().nullish(),
    userId: zod_1.default.string().nullish(),
    dataJson: zod_1.default.record(zod_1.default.string(), zod_2.jsonSchema.optional()).optional(),
    deepLink: zod_1.default.string().nullish(),
    imageUrl: zod_1.default.string().url().nullish(),
    sound: zod_1.default.string().nullish(),
    status: zod_1.default.nativeEnum(client_1.DeliveryStatus).default(client_1.DeliveryStatus.QUEUED),
    topic: zod_1.default.nativeEnum(client_1.NotificationTopic).nullish(),
    locale: zod_1.default.string().nullish(),
    timezone: zod_1.default.string().nullish(),
    campaignId: zod_1.default.string().uuid().nullish(),
    campaignRunId: zod_1.default.string().uuid().nullish(),
    dedupeKey: zod_1.default.string().nullish(),
    ttlSeconds: zod_1.default.number().int().positive().nullish(),
});
exports.createManyNotificationDeliveriesCommandSchema = zod_1.default.array(exports.createNotificationDeliveryCommandSchema);
//# sourceMappingURL=delivery.schema.js.map