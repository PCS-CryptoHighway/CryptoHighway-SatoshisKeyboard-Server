"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.storeItemBidOnlyOneBidPerUserRule = exports.storeItemBidOnlyLowerThanPriceRule = exports.storeItemBidOnlyNotSellerRule = exports.storeItemBidOnlyActiveRule = exports.storeItemCancelOnlyActiveRule = exports.storeItemCreateOnlyEnoughQuantityRule = void 0;
const client_1 = require("@prisma/client");
const rules_service_1 = require("../../../core/services/rules.service");
const error_1 = require("../../../core/types/error");
const db_1 = __importDefault(require("../../../core/config/db"));
const storeItemCreateOnlyEnoughQuantityRule = async ({ userItem, cmd, }) => {
    if (userItem.availableQuantity < cmd.quantity) {
        return [
            false,
            new error_1.HttpError(409, 'not enough quantity', { quantity: userItem.availableQuantity, required: cmd.quantity }, error_1.ErrorCode.CONFLICT),
        ];
    }
    return [true];
};
exports.storeItemCreateOnlyEnoughQuantityRule = storeItemCreateOnlyEnoughQuantityRule;
const storeItemCancelOnlyActiveRule = async ({ storeItem, }) => {
    if (storeItem.status !== client_1.StoreItemStatus.ACTIVE) {
        return [
            false,
            new error_1.HttpError(409, `store item ${storeItem.id} is not ACTIVE`, undefined, error_1.ErrorCode.CONFLICT),
        ];
    }
    return [true];
};
exports.storeItemCancelOnlyActiveRule = storeItemCancelOnlyActiveRule;
const storeItemBidOnlyActiveRule = async ({ storeItem }) => {
    if (storeItem.status !== client_1.StoreItemStatus.ACTIVE) {
        return [
            false,
            new error_1.HttpError(409, `store item ${storeItem.id} is not ACTIVE`, undefined, error_1.ErrorCode.CONFLICT),
        ];
    }
    return [true];
};
exports.storeItemBidOnlyActiveRule = storeItemBidOnlyActiveRule;
const storeItemBidOnlyNotSellerRule = async ({ storeItem, bidderId, }) => {
    if (storeItem.sellerId === bidderId) {
        return [
            false,
            new error_1.HttpError(409, `seller cannot bid on own item`, undefined, error_1.ErrorCode.CONFLICT),
        ];
    }
    return [true];
};
exports.storeItemBidOnlyNotSellerRule = storeItemBidOnlyNotSellerRule;
const storeItemBidOnlyLowerThanPriceRule = async ({ storeItem, bid, }) => {
    if (storeItem.price.lessThan(new client_1.Prisma.Decimal(bid))) {
        return [
            false,
            new error_1.HttpError(409, `bid must be lower than price`, undefined, error_1.ErrorCode.CONFLICT),
        ];
    }
    return [true];
};
exports.storeItemBidOnlyLowerThanPriceRule = storeItemBidOnlyLowerThanPriceRule;
const storeItemBidOnlyOneBidPerUserRule = async ({ storeItem, bidderId, }) => {
    const existing = await db_1.default.storeItemBid.findFirst({
        where: { storeItemId: storeItem.id, bidderId },
    });
    if (!existing) {
        return [true];
    }
    return [
        false,
        new error_1.HttpError(409, `user ${bidderId} has already bid on store item ${storeItem.id}`, undefined, error_1.ErrorCode.CONFLICT),
    ];
};
exports.storeItemBidOnlyOneBidPerUserRule = storeItemBidOnlyOneBidPerUserRule;
rules_service_1.rulesService.register('storeItem.bid', [
    exports.storeItemBidOnlyActiveRule,
    exports.storeItemBidOnlyNotSellerRule,
    exports.storeItemBidOnlyLowerThanPriceRule,
]);
rules_service_1.rulesService.register('storeItem.create', [
    exports.storeItemCreateOnlyEnoughQuantityRule,
]);
rules_service_1.rulesService.register('storeItem.cancel', [exports.storeItemCancelOnlyActiveRule]);
//# sourceMappingURL=store.item.rule.js.map