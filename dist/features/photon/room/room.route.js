"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const room_controller_1 = require("./room.controller");
const room_schema_1 = require("./room.schema");
const validator_1 = require("../../../core/middlewares/validator");
const router = (0, express_1.Router)();
router.post('/', (0, validator_1.validator)(room_schema_1.createRoomRequestSchema), room_controller_1.createRoomHandler);
router.post('/:id/join', (0, validator_1.validator)(room_schema_1.joinRoomRequestSchema), room_controller_1.joinRoomHandler);
router.post('/:id/leave', room_controller_1.leaveRoomHandler);
router.post('/:id/cancel', room_controller_1.cancelRoomHandler);
router.post('/:id/change-host', room_controller_1.changeHostHandler);
router.get('/:id', room_controller_1.getRoomHandler);
router.get('/:id/participant', room_controller_1.getParticipantHandler);
exports.default = router;
//# sourceMappingURL=room.route.js.map