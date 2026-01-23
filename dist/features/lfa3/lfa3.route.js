"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const lfa3_controller_1 = require("./lfa3.controller");
const validator_1 = require("../../core/middlewares/validator");
const lfa3_schema_1 = require("./lfa3.schema");
const router = (0, express_1.Router)();
router.post('/claim', (0, validator_1.validator)(lfa3_schema_1.lfa3ClaimSchema), lfa3_controller_1.claimLfa3Handler);
router.post('/score', (0, validator_1.validator)(lfa3_schema_1.lfa3SubmitScoreSchema), lfa3_controller_1.submitLfa3ScoreHandler);
router.get('/stats', lfa3_controller_1.getUserLfa3StatsHandler);
exports.default = router;
//# sourceMappingURL=lfa3.route.js.map