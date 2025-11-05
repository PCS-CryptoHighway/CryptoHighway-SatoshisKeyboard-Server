"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.transferItemCommandSchema = exports.reserveItemCommandSchema = void 0;
const zod_1 = __importDefault(require("zod"));
exports.reserveItemCommandSchema = zod_1.default.object({
    userItemId: zod_1.default.string().min(1, 'userItemId is required'),
    storeItemId: zod_1.default.string().min(1, 'storeItemId is required'),
    quantity: zod_1.default.number().int().positive(),
});
exports.transferItemCommandSchema = zod_1.default.object({
    fromUserItemId: zod_1.default.string().min(1, 'userItemId is required'),
    toUserId: zod_1.default.string().min(1, 'toUserId is required'),
    itemId: zod_1.default.string().min(1, 'itemId is required'),
    quantity: zod_1.default.number().int().positive(),
});
//# sourceMappingURL=user.item.schema.js.map