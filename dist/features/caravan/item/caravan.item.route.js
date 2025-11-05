"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const validator_1 = require("../../../core/middlewares/validator");
const caravan_item_schema_1 = require("./caravan.item.schema");
const caravan_item_controller_1 = require("./caravan.item.controller");
require("./caravan.item.rules");
const schema_1 = require("../../../core/types/schema");
const router = (0, express_1.Router)();
router.post('/', (0, validator_1.validator)(caravan_item_schema_1.createCaravanItemRequestSchema), caravan_item_controller_1.createCaravanItemHandler);
router.get('/current', (0, validator_1.validator)(schema_1.listItemRequestSchema), caravan_item_controller_1.getActiveCaravanItemsHandler);
router.put('/:id', (0, validator_1.validator)(caravan_item_schema_1.updateCaravanItemRequestSchema), caravan_item_controller_1.updateCaravanItemHandler);
router.get('/:id', caravan_item_controller_1.getCaravanItemByIdHandler);
router.delete('/:id', caravan_item_controller_1.deleteCaravanItemHandler);
router.get('/', (0, validator_1.validator)(schema_1.listItemRequestSchema), caravan_item_controller_1.getAllCaravanItemsHandler);
exports.default = router;
//# sourceMappingURL=caravan.item.route.js.map