"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const leaderboard_controller_1 = require("./leaderboard.controller");
const validator_1 = require("../../core/middlewares/validator");
const schema_1 = require("../../core/types/schema");
const router = (0, express_1.Router)();
router.get('/:title', (0, validator_1.validator)(schema_1.listItemRequestSchema), leaderboard_controller_1.getLeaderboardHandler);
router.get('/:title/me', leaderboard_controller_1.getUserLeaderboardSummaryHandler);
exports.default = router;
//# sourceMappingURL=leaderboard.route.js.map