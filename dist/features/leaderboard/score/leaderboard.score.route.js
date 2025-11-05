"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const validator_1 = require("../../../core/middlewares/validator");
const schema_1 = require("../../../core/types/schema");
const leaderboard_score_controller_1 = require("./leaderboard.score.controller");
const express_1 = require("express");
const router = (0, express_1.Router)();
router.get('/', (0, validator_1.validator)(schema_1.listItemRequestSchema), leaderboard_score_controller_1.listLeaderboardScoreHandler);
exports.default = router;
//# sourceMappingURL=leaderboard.score.route.js.map