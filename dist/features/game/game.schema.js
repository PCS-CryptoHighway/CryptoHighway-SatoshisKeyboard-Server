"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getGameRequestSchema = exports.deleteGameRequestSchema = exports.updateGameCommandSchema = exports.updateGameRequestSchema = exports.createGameCommandSchema = exports.createGameRequestSchema = void 0;
const zod_1 = require("zod");
const schema_1 = require("../../core/types/schema");
/** Oyun oluşturma isteği şeması. */
exports.createGameRequestSchema = zod_1.z.object({
    body: zod_1.z.object({
        name: zod_1.z.string().min(1, 'Name is required.'),
        description: zod_1.z.string().min(1, 'Description is required.'),
        status: zod_1.z.enum(['ACTIVE', 'INACTIVE']),
        icon: zod_1.z.string().url('Icon must be a valid URL.'),
        gameCode: zod_1.z.string().min(1, 'Game code is required.'),
    }),
});
/** Oyun oluşturma komutu şeması. */
exports.createGameCommandSchema = zod_1.z.object({
    name: zod_1.z.string().min(1, 'Name is required.'),
    description: zod_1.z.string().min(1, 'Description is required.'),
    status: zod_1.z.enum(['ACTIVE', 'INACTIVE']),
    icon: zod_1.z.string().url('Icon must be a valid URL.'),
    gameCode: zod_1.z.string().min(1, 'Game code is required.'),
});
/** Oyun güncelleme isteği şeması. */
exports.updateGameRequestSchema = zod_1.z.object({
    body: zod_1.z
        .object({
        name: zod_1.z.string().min(1, 'Name is required.').optional(),
        description: zod_1.z.string().min(1, 'Description is required.').optional(),
        status: zod_1.z.enum(['ACTIVE', 'INACTIVE']).optional(),
        icon: zod_1.z.string().url('Icon must be a valid URL.').optional(),
        gameCode: zod_1.z.string().min(1, 'Game code is required.').optional(),
    })
        .strict(),
    params: schema_1.idParamSchema.shape.params,
});
/** Oyun güncelleme komutu şeması. */
exports.updateGameCommandSchema = zod_1.z.object({
    id: zod_1.z.string().min(1, 'ID is required.'),
    name: zod_1.z.string().min(1, 'Name is required.').optional(),
    description: zod_1.z.string().min(1, 'Description is required.').optional(),
    status: zod_1.z.enum(['ACTIVE', 'INACTIVE']).optional(),
    icon: zod_1.z.string().url('Icon must be a valid URL.').optional(),
    gameCode: zod_1.z.string().min(1, 'Game code is required.').optional(),
});
exports.deleteGameRequestSchema = schema_1.idParamSchema;
exports.getGameRequestSchema = schema_1.idParamSchema;
//# sourceMappingURL=game.schema.js.map