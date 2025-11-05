"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const purchase_schema_1 = require("./purchase.schema");
const validator_1 = require("../../core/middlewares/validator");
const purchase_controller_1 = require("./purchase.controller");
const schema_1 = require("../../core/types/schema");
const router = (0, express_1.Router)();
router.post('/', (0, validator_1.validator)(purchase_schema_1.createPurchaseRequestSchema), purchase_controller_1.purchaseHandler);
router.get('/', (0, validator_1.validator)(schema_1.listItemRequestSchema), purchase_controller_1.getAllPurchasesHandler);
exports.default = router;
//# sourceMappingURL=purchase.route.js.map