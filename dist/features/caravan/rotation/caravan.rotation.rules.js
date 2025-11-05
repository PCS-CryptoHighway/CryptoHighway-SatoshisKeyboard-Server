"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const error_1 = require("../../../core/types/error");
const db_1 = __importDefault(require("../../../core/config/db"));
const rules_service_1 = require("../../../core/services/rules.service");
const noOverlapRule = async ({ startsAt, endsAt, type }) => {
    const exists = await db_1.default.caravanRotation.findFirst({
        where: {
            type,
            startsAt: { lt: endsAt },
            endsAt: { gt: startsAt },
        },
    });
    if (exists) {
        return [
            false,
            new error_1.HttpError(409, `${type} rotation already exists in this time range`, undefined, error_1.ErrorCode.ENTITY_ALREADY_EXISTS),
        ];
    }
    return [true];
};
const noOverlapOnUpdateRule = async ({ id, startsAt, endsAt, type, }) => {
    if (!id)
        return [true];
    const exists = await db_1.default.caravanRotation.findFirst({
        where: {
            type,
            startsAt: { lt: endsAt },
            endsAt: { gt: startsAt },
            id: { not: id },
        },
    });
    if (exists) {
        return [
            false,
            new error_1.HttpError(409, `${type} rotation overlaps another rotation`, undefined, error_1.ErrorCode.ENTITY_ALREADY_EXISTS),
        ];
    }
    return [true];
};
rules_service_1.rulesService.register('caravan.rotation.create', [noOverlapRule]);
rules_service_1.rulesService.register('caravan.rotation.update', [noOverlapOnUpdateRule]);
//# sourceMappingURL=caravan.rotation.rules.js.map