"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const leaderboard_config_schema_1 = require("./leaderboard.config.schema");
const express_1 = require("express");
const validator_1 = require("../../../core/middlewares/validator");
const leaderboard_config_controller_1 = require("./leaderboard.config.controller");
const router = (0, express_1.Router)();
router.post('/', (0, validator_1.validator)(leaderboard_config_schema_1.createLeaderboardConfigRequestSchema), leaderboard_config_controller_1.createLeaderboardConfigHandler);
router.post('/:name', (0, validator_1.validator)(leaderboard_config_schema_1.updateLeaderboardConfigRequestSchema), leaderboard_config_controller_1.updateLeaderboardConfigHandler);
router.delete('/:name', leaderboard_config_controller_1.deleteLeaderboardConfigHandler);
router.get('/:name', leaderboard_config_controller_1.findByNameHandler);
router.get('/', leaderboard_config_controller_1.findAllHandler);
exports.default = router;
//# sourceMappingURL=leaderboard.config.route.js.map