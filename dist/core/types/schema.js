"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.listItemRequestSchema = exports.requestSchema = exports.idParamSchema = void 0;
const zod_1 = require("zod");
/**
 * Route parametrelerinde tekil `id` doğrulaması.
 */
exports.idParamSchema = zod_1.z.object({
    params: zod_1.z.object({
        id: zod_1.z.string().min(1, 'ID is required'),
    }),
});
/**
 * Ortak query parametreleri (örn. includes) için temel istek şeması.
 */
exports.requestSchema = zod_1.z.object({
    query: zod_1.z.object({
        includes: zod_1.z
            .string()
            .optional()
            .transform(val => val
            ? val
                .split(',')
                .map(x => x.trim())
                .filter(Boolean)
            : []),
    }),
});
const singleQueryStringSchema = zod_1.z
    .string()
    .refine(val => /^[a-zA-Z0-9_.]+(>=|<=|==|!=|=cont=|>|<).+$/.test(val), {
    message: "Query must be in 'field[OPERATOR]value' format (e.g. name==Kaan, price>10, storeProduct!=null).",
});
// Liste için genişleten schema
exports.listItemRequestSchema = exports.requestSchema.extend({
    query: exports.requestSchema.shape.query.extend({
        page: zod_1.z
            .string()
            .optional()
            .transform(val => (val ? parseInt(val, 10) : undefined))
            .refine(val => val === undefined || (Number.isInteger(val) && val > 0), {
            message: 'Page must be a positive integer.',
        }),
        size: zod_1.z
            .string()
            .optional()
            .transform(val => (val ? parseInt(val, 10) : 20)) // default 20
            .refine(v => Number.isInteger(v) && v > 0 && v <= 100, {
            message: 'Size must be between 1 and 100.',
        }),
        cursor: zod_1.z
            .string()
            .optional()
            .transform(v => (v && v.trim() !== '' ? v.trim() : undefined)),
        limit: zod_1.z
            .string()
            .optional()
            .transform(v => (v ? parseInt(v, 10) : 20)) // default 20
            .refine(v => Number.isInteger(v) && v > 0 && v <= 100, {
            message: 'Limit must be between 1 and 100.',
        }),
        search: zod_1.z.string().optional(),
        sort: zod_1.z
            .string()
            .optional()
            .refine(val => {
            if (!val)
                return true;
            const sortParts = val.split(',');
            const partRegex = /^\w+:(asc|desc)$/i;
            return sortParts.every(part => partRegex.test(part.trim()));
        }, {
            message: "Sort must be in 'field:asc' or 'field:desc' format.",
        }),
        query: zod_1.z.union([singleQueryStringSchema, zod_1.z.array(singleQueryStringSchema)]).optional(),
    }),
});
//# sourceMappingURL=schema.js.map