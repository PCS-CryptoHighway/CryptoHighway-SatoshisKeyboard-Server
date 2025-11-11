"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.createUserNotificationPreferenceCommandSchema = exports.createUserNotificationPreferenceRequestSchema = void 0;
const zod_1 = __importDefault(require("zod"));
const time_1 = require("../../../utils/time");
const client_1 = require("@prisma/client");
exports.createUserNotificationPreferenceRequestSchema = zod_1.default.object({
    body: zod_1.default.object({
        pushEnabled: zod_1.default.boolean(),
        locale: time_1.localeSchema,
        timezone: time_1.timezoneSchema,
        allowedTopics: zod_1.default.array(zod_1.default.nativeEnum(client_1.NotificationTopic)),
    }),
});
exports.createUserNotificationPreferenceCommandSchema = zod_1.default
    .object({
    userId: zod_1.default.string().min(1, 'User ID is required'),
    pushEnabled: zod_1.default.boolean(),
    locale: time_1.localeSchema,
    timezone: time_1.timezoneSchema,
    allowedTopics: zod_1.default.array(zod_1.default.nativeEnum(client_1.NotificationTopic)),
})
    .strict();
//# sourceMappingURL=preference.schema.js.map