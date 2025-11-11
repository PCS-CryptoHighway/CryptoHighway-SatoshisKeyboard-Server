"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.createDeviceTokenCommandSchema = exports.createDeviceTokenSchema = void 0;
const zod_1 = __importDefault(require("zod"));
const client_1 = require("@prisma/client");
const time_1 = require("../../../utils/time");
exports.createDeviceTokenSchema = zod_1.default.object({
    body: zod_1.default.object({
        token: zod_1.default.string().min(1, 'Token is required'),
        platform: zod_1.default.nativeEnum(client_1.PushPlatform),
        locale: time_1.localeSchema,
        timezone: time_1.timezoneSchema,
        appVersion: zod_1.default.string().optional(),
    }),
});
exports.createDeviceTokenCommandSchema = zod_1.default
    .object({
    userId: zod_1.default.string().min(1, 'User ID is required'),
    token: zod_1.default.string().min(1, 'Token is required'),
    platform: zod_1.default.nativeEnum(client_1.PushPlatform),
    locale: time_1.localeSchema,
    timezone: time_1.timezoneSchema,
    appVersion: zod_1.default.string().optional(),
})
    .strict();
//# sourceMappingURL=device.schema.js.map