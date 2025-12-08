"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const validator_1 = require("../../../core/middlewares/validator");
const position_schema_1 = require("./position.schema");
const position_controller_1 = require("./position.controller");
const schema_1 = require("../../../core/types/schema");
const router = (0, express_1.Router)();
//TODO: TESTLER YAZILACAK
router.put('/:id', (0, validator_1.validator)(position_schema_1.addOrderRequestSchema), position_controller_1.addOrderHandler);
router.post('/:id/close', position_controller_1.closePositionHandler);
router.get('/', (0, validator_1.validator)(schema_1.listItemRequestSchema), position_controller_1.getPositionsHandler);
router.delete('/close-all', position_controller_1.closeAllPositionsHandler);
router.post('/harvest-profits', position_controller_1.harvestProfitsHandler);
router.get('/harvest-profits/preview', position_controller_1.harvestPreviewHandler);
exports.default = router;
//# sourceMappingURL=position.route.js.map