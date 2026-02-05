"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const leaderboard_controller_1 = require("./leaderboard.controller");
const validator_1 = require("../../core/middlewares/validator");
const schema_1 = require("../../core/types/schema");
const leaderboard_reward_controller_1 = require("./reward/leaderboard.reward.controller");
const permission_1 = require("../../core/middlewares/permission");
const leaderboard_reward_schema_1 = require("./reward/leaderboard.reward.schema");
const router = (0, express_1.Router)();
// --- Reward Config (Admin Only) ---
router.post('/rewards/config', (0, permission_1.requirePermission)('leaderboard/UPDATE', ['ADMIN']), (0, validator_1.validator)(leaderboard_reward_schema_1.createRewardConfigSchema), leaderboard_reward_controller_1.createRewardConfigHandler);
router.get('/rewards/config', (0, permission_1.requirePermission)('leaderboard/READ', ['ADMIN']), leaderboard_reward_controller_1.getRewardConfigHandler);
router.put('/rewards/config/:id', (0, permission_1.requirePermission)('leaderboard/UPDATE', ['ADMIN']), (0, validator_1.validator)(leaderboard_reward_schema_1.updateRewardConfigSchema), leaderboard_reward_controller_1.updateRewardConfigHandler);
router.post('/rewards/distribute-manual', (0, permission_1.requirePermission)('leaderboard/UPDATE', ['ADMIN']), (0, validator_1.validator)(leaderboard_reward_schema_1.manualDistributionSchema), leaderboard_reward_controller_1.manualDistributionHandler);
// Public Leaderboard Access
router.get('/:title', (0, validator_1.validator)(schema_1.listItemRequestSchema), leaderboard_controller_1.getLeaderboardHandler);
exports.default = router;
//# sourceMappingURL=leaderboard.route.js.map