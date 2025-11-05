"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.updateCaravanItemCommandSchema = exports.updateCaravanItemRequestSchema = exports.createCaravanItemCommandSchema = exports.createCaravanItemRequestSchema = void 0;
const zod_1 = require("zod");
const client_1 = require("@prisma/client");
const time_1 = require("../../../utils/time");
const DAY_MS = 24 * 60 * 60 * 1000;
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
    status: zod_1.z.nativeEnum(client_1.CaravanItemStatus).optional(),
    startsAt: zod_1.z.any().transform(time_1.toUtcMidnight),
    endsAt: zod_1.z.any().transform(time_1.toUtcMidnight),
})
    .superRefine((v, ctx) => {
    const start = v.startsAt;
    const end = v.endsAt;
    if (isNaN(start.getTime())) {
        ctx.addIssue({
            code: zod_1.z.ZodIssueCode.custom,
            message: 'startsAt must be a valid date',
            path: ['startsAt'],
        });
    }
    if (isNaN(end.getTime())) {
        ctx.addIssue({
            code: zod_1.z.ZodIssueCode.custom,
            message: 'endsAt must be a valid date',
            path: ['endsAt'],
        });
    }
    if (isNaN(start.getTime()) || isNaN(end.getTime()))
        return;
    if (start.getTime() < (0, time_1.tomorrowUtc00)().getTime()) {
        ctx.addIssue({
            code: zod_1.z.ZodIssueCode.custom,
            message: 'startsAt only future dates can be entered',
            path: ['startsAt'],
        });
    }
    if (end.getTime() - start.getTime() < DAY_MS) {
        ctx.addIssue({
            code: zod_1.z.ZodIssueCode.custom,
            message: 'endsAt must be at least 1 day after startsAt',
            path: ['endsAt'],
        });
    }
})
    .transform(v => ({
    ...v,
    status: client_1.CaravanItemStatus.SCHEDULED,
}));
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
    startsAt: zod_1.z.any().transform(time_1.toUtcMidnight).optional(),
    endsAt: zod_1.z.any().transform(time_1.toUtcMidnight).optional(),
})
    .superRefine((v, ctx) => {
    if (v.startsAt) {
        if (isNaN(v.startsAt.getTime())) {
            ctx.addIssue({
                code: zod_1.z.ZodIssueCode.custom,
                message: 'startsAt must be a valid date',
                path: ['startsAt'],
            });
        }
    }
    if (v.endsAt) {
        if (isNaN(v.endsAt.getTime())) {
            ctx.addIssue({
                code: zod_1.z.ZodIssueCode.custom,
                message: 'endsAt must be a valid date',
                path: ['endsAt'],
            });
        }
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
})
    .transform(v => {
    if (v.status === client_1.CaravanItemStatus.ENDED) {
        v.endsAt = (0, time_1.toUtcMidnight)(new Date());
    }
    return v;
});
//# sourceMappingURL=caravan.item.schema.js.map