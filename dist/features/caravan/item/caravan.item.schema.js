"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.updateCaravanItemCommandSchema = exports.updateCaravanItemRequestSchema = exports.createCaravanItemCommandSchema = exports.createCaravanItemRequestSchema = void 0;
const zod_1 = require("zod");
const client_1 = require("@prisma/client");
const DAY_MS = 24 * 60 * 60 * 1000;
const parseDateValue = (value) => {
    const parsed = value instanceof Date ? new Date(value) : new Date(String(value));
    return parsed;
};
const validDateRefinement = (value, ctx, field) => {
    if (Number.isNaN(value.getTime())) {
        ctx.addIssue({
            code: zod_1.z.ZodIssueCode.custom,
            message: `${field} must be a valid date`,
            path: [field],
        });
    }
};
exports.createCaravanItemRequestSchema = zod_1.z.object({
    body: zod_1.z.object({
        storeProductId: zod_1.z.string().min(1, 'storeProductId is required'),
        itemId: zod_1.z.string().min(1, 'itemId is required'),
        startsAt: zod_1.z.string().datetime(),
        endsAt: zod_1.z.string().datetime(),
    }),
});
exports.createCaravanItemCommandSchema = zod_1.z
    .object({
    storeProductId: zod_1.z.string().min(1, 'storeProductId is required'),
    itemId: zod_1.z.string().min(1, 'itemId is required'),
    startsAt: zod_1.z.any().transform(parseDateValue),
    endsAt: zod_1.z.any().transform(parseDateValue),
})
    .superRefine((v, ctx) => {
    const start = v.startsAt;
    const end = v.endsAt;
    validDateRefinement(start, ctx, 'startsAt');
    validDateRefinement(end, ctx, 'endsAt');
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
        return;
    }
    if (end.getTime() - start.getTime() < DAY_MS) {
        ctx.addIssue({
            code: zod_1.z.ZodIssueCode.custom,
            message: 'endsAt must be at least 1 day after startsAt',
            path: ['endsAt'],
        });
    }
});
exports.updateCaravanItemRequestSchema = zod_1.z.object({
    body: zod_1.z.object({
        status: zod_1.z.nativeEnum(client_1.CaravanItemStatus).optional(),
        startsAt: zod_1.z.string().datetime().optional(),
        endsAt: zod_1.z.string().datetime().optional(),
    }),
});
exports.updateCaravanItemCommandSchema = zod_1.z
    .object({
    id: zod_1.z.string().min(1),
    status: zod_1.z.nativeEnum(client_1.CaravanItemStatus).optional(),
    startsAt: zod_1.z.any().transform(parseDateValue).optional(),
    endsAt: zod_1.z.any().transform(parseDateValue).optional(),
})
    .superRefine((v, ctx) => {
    if (v.startsAt) {
        validDateRefinement(v.startsAt, ctx, 'startsAt');
    }
    if (v.endsAt) {
        validDateRefinement(v.endsAt, ctx, 'endsAt');
    }
    if (v.startsAt && v.endsAt) {
        const start = v.startsAt;
        const end = v.endsAt;
        if (end.getTime() - start.getTime() < DAY_MS) {
            ctx.addIssue({
                code: zod_1.z.ZodIssueCode.custom,
                message: 'endsAt must be at least 1 day after startsAt',
                path: ['endsAt'],
            });
        }
    }
});
//# sourceMappingURL=caravan.item.schema.js.map