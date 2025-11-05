"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const validator_1 = require("../../../core/middlewares/validator");
const store_item_schema_1 = require("./store.item.schema");
const store_item_controller_1 = require("./store.item.controller");
require("./store.item.rule");
const schema_1 = require("../../../core/types/schema");
const router = (0, express_1.Router)();
router.post('/items', (0, validator_1.validator)(store_item_schema_1.createStoreItemRequestSchema), store_item_controller_1.createStoreItemHandler);
router.get('/items/:id', (0, validator_1.validator)(store_item_schema_1.getStoreItemRequestSchema), store_item_controller_1.getStoreItemHandler);
router.delete('/items/:id', (0, validator_1.validator)(store_item_schema_1.deleteStoreItemRequestSchema), store_item_controller_1.deleteStoreItemHandler);
router.get('/items', (0, validator_1.validator)(schema_1.listItemRequestSchema), store_item_controller_1.listStoreItemsHandler);
router.post('/items/:id/purchase', (0, validator_1.validator)(store_item_schema_1.purchaseStoreItemRequestSchema), store_item_controller_1.purchaseStoreItemHandler);
router.post('/items/:id/bid', (0, validator_1.validator)(store_item_schema_1.bidStoreItemRequestSchema), store_item_controller_1.bidStoreItemHandler);
exports.default = router;
//# sourceMappingURL=store.item.route.js.map