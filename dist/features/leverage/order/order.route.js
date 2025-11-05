"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const order_controller_1 = require("./order.controller");
const validator_1 = require("../../../core/middlewares/validator");
const order_schema_1 = require("./order.schema");
const router = (0, express_1.Router)();
//TODO: TESTLER YAZILACAK
router.post('/', (0, validator_1.validator)(order_schema_1.createOrderRequestSchema), order_controller_1.createOrderHandler);
router.get('/', order_controller_1.getOrdersHandler);
router.post('/:id/close', order_controller_1.closeOrderHandler);
router.put('/:id', (0, validator_1.validator)(order_schema_1.editOrderRequestSchema), order_controller_1.editOrderHandler);
exports.default = router;
//# sourceMappingURL=order.route.js.map