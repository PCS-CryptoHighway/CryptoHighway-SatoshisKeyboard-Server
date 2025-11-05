"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const match_controller_1 = require("./match.controller");
const match_schema_1 = require("./match.schema");
const validator_1 = require("../../../core/middlewares/validator");
const router = (0, express_1.Router)();
router.post('/', (0, validator_1.validator)(match_schema_1.createMatchRequestSchema), match_controller_1.createMatchHandler);
router.post('/:id/finish', (0, validator_1.validator)(match_schema_1.finishMatchAndSubmitScoreRequestSchema), match_controller_1.finishMatchAndSubmitScoreHandler);
exports.default = router;
//# sourceMappingURL=match.route.js.map