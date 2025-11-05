"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const validator_1 = require("../../../core/middlewares/validator");
const bid_controller_1 = require("./bid.controller");
const schema_1 = require("../../../core/types/schema");
const router = (0, express_1.Router)({ mergeParams: true });
router.get('/', (0, validator_1.validator)(schema_1.listItemRequestSchema), bid_controller_1.listBidHandler);
exports.default = router;
//# sourceMappingURL=bid.route.js.map