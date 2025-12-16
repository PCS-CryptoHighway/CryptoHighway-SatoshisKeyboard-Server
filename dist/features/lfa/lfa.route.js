"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const lfa_controller_1 = require("./lfa.controller");
const validator_1 = require("../../core/middlewares/validator");
const lfa_schema_1 = require("./lfa.schema");
const router = (0, express_1.Router)();
router.post('/claim', (0, validator_1.validator)(lfa_schema_1.lfaClaimSchema), lfa_controller_1.claimLfaHandler);
router.post('/score', (0, validator_1.validator)(lfa_schema_1.lfaSubmitScoreSchema), lfa_controller_1.submitLfaScoreHandler);
router.get('/stats', lfa_controller_1.getUserLfaStatsHandler);
exports.default = router;
//# sourceMappingURL=lfa.route.js.map