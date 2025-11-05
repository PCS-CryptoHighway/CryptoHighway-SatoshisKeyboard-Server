"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const friend_schema_1 = require("./friend.schema");
const friend_controller_1 = require("./friend.controller");
const validator_1 = require("../../core/middlewares/validator");
const schema_1 = require("../../core/types/schema");
const router = (0, express_1.Router)();
router.post('/requests', (0, validator_1.validator)(friend_schema_1.createFriendRequestSchema), friend_controller_1.createFriendRequestHandler);
router.post('/requests/:id/accept', friend_controller_1.acceptFriendRequestHandler);
router.post('/requests/:id/reject', friend_controller_1.rejectFriendRequestHandler);
router.get('/', (0, validator_1.validator)(schema_1.listItemRequestSchema), friend_controller_1.listFriendsHandler);
router.get('/requests', (0, validator_1.validator)(schema_1.listItemRequestSchema), friend_controller_1.listFriendRequestsHandler);
exports.default = router;
//# sourceMappingURL=friend.route.js.map