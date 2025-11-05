"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.addFavoriteCoinCommandSchema = exports.addFavoriteCoinRequestSchema = void 0;
const zod_1 = __importDefault(require("zod"));
exports.addFavoriteCoinRequestSchema = zod_1.default.object({
    body: zod_1.default
        .object({
        coin: zod_1.default.string().min(1, 'Coin is required'),
    })
        .strict(),
});
exports.addFavoriteCoinCommandSchema = zod_1.default
    .object({
    coin: zod_1.default
        .string()
        .min(1, 'Coin is required')
        .transform(val => val.trim().toUpperCase()),
    userId: zod_1.default.string().min(1, 'User ID is required'),
})
    .strict();
//# sourceMappingURL=favorite.schema.js.map