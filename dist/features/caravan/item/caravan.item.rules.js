"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const error_1 = require("../../../core/types/error");
const db_1 = __importDefault(require("../../../core/config/db"));
const rules_service_1 = require("../../../core/services/rules.service");
const client_1 = require("@prisma/client");
const time_1 = require("../../../utils/time");
const store_product_service_1 = require("../../store-product/store-product.service");
const DAY_MS = 24 * 60 * 60 * 1000;
const noOverlapCreate = async ({ storeProductId, startsAt, endsAt, }) => {
    const hit = await db_1.default.caravanItem.findFirst({
        where: {
            storeProductId,
            status: { in: [client_1.CaravanItemStatus.SCHEDULED, client_1.CaravanItemStatus.ACTIVE] },
            startsAt: { lt: endsAt },
            endsAt: { gt: startsAt },
        },
        select: { id: true },
    });
    if (hit) {
        return [
            false,
            new error_1.HttpError(409, 'Bu item + storeProduct için çakışan tarih aralığı var', undefined, error_1.ErrorCode.ENTITY_ALREADY_EXISTS),
        ];
    }
    return [true];
};
const storeProductExists = async ({ storeProductId }) => {
    const exists = await (0, store_product_service_1.existsStoreProduct)(storeProductId);
    if (!exists) {
        return [
            false,
            new error_1.HttpError(404, 'Store product not found', undefined, error_1.ErrorCode.ENTITY_NOT_FOUND),
        ];
    }
    return [true];
};
const noOverlapUpdate = async ({ id, storeProductId, startsAt, endsAt, }) => {
    if (!id)
        return [true];
    const hit = await db_1.default.caravanItem.findFirst({
        where: {
            id: { not: id },
            storeProductId,
            status: { in: ['SCHEDULED', 'ACTIVE'] },
            startsAt: { lt: endsAt },
            endsAt: { gt: startsAt },
        },
        select: { id: true },
    });
    if (hit) {
        return [
            false,
            new error_1.HttpError(409, 'Güncelleme mevcut pencereyle çakışıyor', undefined, error_1.ErrorCode.ENTITY_ALREADY_EXISTS),
        ];
    }
    return [true];
};
const statusBasedDateValidation = async (newData) => {
    const { id, status: finalStatus, startsAt: finalStartsAt, endsAt: finalEndsAt } = newData;
    const exists = await db_1.default.caravanItem.findUnique({
        where: { id: id },
        select: { id: true },
    });
    if (!exists) {
        return [
            false,
            new error_1.HttpError(404, 'This item does not exist', undefined, error_1.ErrorCode.ENTITY_NOT_FOUND),
        ];
    }
    const now = new Date();
    const todayUtc00 = (0, time_1.toUtcMidnight)(now);
    if (finalStatus === client_1.CaravanItemStatus.CANCELED) {
        return [true];
    }
    if (finalStatus === client_1.CaravanItemStatus.ENDED) {
        if (finalStartsAt.getTime() >= todayUtc00.getTime()) {
            return [
                false,
                new error_1.HttpError(400, 'The start date must be in the past to change to ENDED status.', undefined, 'INVALID_INPUT'),
            ];
        }
        return [true];
    }
    if (finalStatus === client_1.CaravanItemStatus.SCHEDULED) {
        if (finalStartsAt.getTime() <= todayUtc00.getTime()) {
            return [
                false,
                new error_1.HttpError(400, 'The start date must be in the future for SCHEDULED status.', undefined, 'INVALID_INPUT'),
            ];
        }
        if (finalEndsAt.getTime() - finalStartsAt.getTime() < DAY_MS) {
            return [
                false,
                new error_1.HttpError(400, 'The end date must be at least 1 day after the start date.', undefined, 'INVALID_INPUT'),
            ];
        }
        return [true];
    }
    if (finalStatus === client_1.CaravanItemStatus.ACTIVE) {
        if (finalStartsAt.getTime() > todayUtc00.getTime() ||
            finalEndsAt.getTime() <= todayUtc00.getTime()) {
            return [
                false,
                new error_1.HttpError(400, 'The start date must be in the past and the end date must be in the future for ACTIVE status.', undefined, 'INVALID_INPUT'),
            ];
        }
        return [true];
    }
    return [true];
};
rules_service_1.rulesService.register('caravan.item.create', [noOverlapCreate, storeProductExists]);
rules_service_1.rulesService.register('caravan.item.update', [
    noOverlapUpdate,
    statusBasedDateValidation,
    storeProductExists,
]);
//# sourceMappingURL=caravan.item.rules.js.map