"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getAppInfoByPlatformRequestSchema = exports.updateAppInfoCommandSchema = exports.updateAppInfoRequestSchema = exports.createAppInfoCommandSchema = exports.createAppInfoRequestSchema = exports.platformSchema = void 0;
const zod_1 = require("zod");
const client_1 = require("@prisma/client");
exports.platformSchema = zod_1.z.nativeEnum(client_1.Platform);
exports.createAppInfoRequestSchema = zod_1.z.object({
    body: zod_1.z.object({
        platform: exports.platformSchema,
        minVersion: zod_1.z.string().min(1, 'minVersion is required'),
        currentVersion: zod_1.z.string().min(1, 'currentVersion is required'),
    }),
});
exports.createAppInfoCommandSchema = zod_1.z.object({
    platform: exports.platformSchema,
    minVersion: zod_1.z.string().min(1, 'minVersion is required'),
    currentVersion: zod_1.z.string().min(1, 'currentVersion is required'),
});
exports.updateAppInfoRequestSchema = zod_1.z.object({
    params: zod_1.z.object({
        platform: exports.platformSchema,
    }),
    body: zod_1.z.object({
        minVersion: zod_1.z.string().min(1, 'minVersion is required').optional(),
        currentVersion: zod_1.z.string().min(1, 'currentVersion is required').optional(),
    }),
});
exports.updateAppInfoCommandSchema = zod_1.z.object({
    platform: exports.platformSchema,
    minVersion: zod_1.z.string().min(1, 'minVersion is required').optional(),
    currentVersion: zod_1.z.string().min(1, 'currentVersion is required').optional(),
});
exports.getAppInfoByPlatformRequestSchema = zod_1.z.object({
    params: zod_1.z.object({
        platform: exports.platformSchema,
    }),
});
//# sourceMappingURL=app.schema.js.map