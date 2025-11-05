"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const key_route_1 = __importDefault(require("./key/key.route"));
const room_route_1 = __importDefault(require("./room/room.route"));
const photon_middleware_1 = require("./photon.middleware");
const validator_1 = require("../../core/middlewares/validator");
const schema_1 = require("../../core/types/schema");
const room_controller_1 = require("./room/room.controller");
const match_route_1 = __importDefault(require("./match/match.route"));
const router = (0, express_1.Router)();
router.use('/key', key_route_1.default);
router.get('/rooms', (0, validator_1.validator)(schema_1.listItemRequestSchema), room_controller_1.getRoomListHandler);
router.use('/rooms', (0, photon_middleware_1.validateApiKey)(['room:create', 'room:join']), room_route_1.default);
router.use('/matches', (0, photon_middleware_1.validateApiKey)(['score:submit']), match_route_1.default);
exports.default = router;
//# sourceMappingURL=photon.route.js.map