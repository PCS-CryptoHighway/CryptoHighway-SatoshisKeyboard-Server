"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.createFriendRequestCommandSchema = exports.createFriendRequestSchema = void 0;
const zod_1 = __importDefault(require("zod"));
exports.createFriendRequestSchema = zod_1.default.object({
    body: zod_1.default.object({
        username: zod_1.default.string(),
    }),
});
exports.createFriendRequestCommandSchema = zod_1.default.object({
    username: zod_1.default.string(),
    requesterId: zod_1.default.string(),
});
//# sourceMappingURL=friend.schema.js.map