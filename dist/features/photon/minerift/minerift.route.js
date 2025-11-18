"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const room_route_1 = __importDefault(require("./room/room.route"));
const router = (0, express_1.Router)();
router.use('/rooms', room_route_1.default);
exports.default = router;
//# sourceMappingURL=minerift.route.js.map