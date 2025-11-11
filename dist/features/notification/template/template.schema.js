"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.createNotificationTemplateVariantCommandSchema = exports.createNotificationTemplateCommandSchema = exports.createNotificationTemplateVariantRequestSchema = exports.createNotificationTemplateRequestSchema = void 0;
const zod_1 = __importDefault(require("zod"));
const time_1 = require("../../../utils/time");
const zod_2 = require("../../../utils/zod");
exports.createNotificationTemplateRequestSchema = zod_1.default.object({
    body: zod_1.default.object({
        key: zod_1.default.string().min(1, 'Key is required'),
        title: zod_1.default.string().min(1, 'Title is required'),
        body: zod_1.default.string().min(1, 'Body is required'),
        data: zod_1.default.record(zod_1.default.string(), zod_2.jsonSchema.optional()).optional(),
        deepLink: zod_1.default.string().optional(),
        imageUrl: zod_1.default.string().optional(),
        sound: zod_1.default.string().optional(),
    }),
});
exports.createNotificationTemplateVariantRequestSchema = zod_1.default.object({
    body: zod_1.default.object({
        locale: time_1.localeSchema,
        title: zod_1.default.string().min(1, 'Title is required'),
        body: zod_1.default.string().min(1, 'Body is required'),
        data: zod_1.default.record(zod_1.default.string(), zod_2.jsonSchema.optional()).optional(),
        deepLink: zod_1.default.string().optional(),
        imageUrl: zod_1.default.string().optional(),
        sound: zod_1.default.string().optional(),
    }),
});
exports.createNotificationTemplateCommandSchema = zod_1.default.object({
    key: zod_1.default.string().min(1, 'Key is required'),
    title: zod_1.default.string().min(1, 'Title is required'),
    body: zod_1.default.string().min(1, 'Body is required'),
    data: zod_1.default.record(zod_1.default.string(), zod_2.jsonSchema.optional()).optional(),
    deepLink: zod_1.default.string().optional(),
    imageUrl: zod_1.default.string().optional(),
    sound: zod_1.default.string().optional(),
    createdById: zod_1.default.string().optional(),
});
exports.createNotificationTemplateVariantCommandSchema = zod_1.default.object({
    templateId: zod_1.default.string().min(1, 'Template ID is required'),
    locale: time_1.localeSchema,
    title: zod_1.default.string().min(1, 'Title is required'),
    body: zod_1.default.string().min(1, 'Body is required'),
    data: zod_1.default.record(zod_1.default.string(), zod_2.jsonSchema.optional()).optional(),
    deepLink: zod_1.default.string().optional(),
    imageUrl: zod_1.default.string().optional(),
    sound: zod_1.default.string().optional(),
});
//# sourceMappingURL=template.schema.js.map