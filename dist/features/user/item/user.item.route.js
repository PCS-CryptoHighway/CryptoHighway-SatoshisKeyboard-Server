"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const user_item_controller_1 = require("./user.item.controller");
const schema_1 = require("../../../core/types/schema");
const validator_1 = require("../../../core/middlewares/validator");
const router = (0, express_1.Router)({ mergeParams: true });
router.get('/', (0, validator_1.validator)(schema_1.listItemRequestSchema), user_item_controller_1.getUserItemsHandler);
router.get('/game/:gameSlug', user_item_controller_1.getUserGameItemsHandler);
router.get('/equipped/:gameSlug', user_item_controller_1.getEquippedGameItemsHandler);
router.post('/equip', user_item_controller_1.equipUserItemHandler);
router.delete('/equip/:gameSlug/:slot', user_item_controller_1.unequipUserItemHandler);
router.get('/by-item/:itemId', user_item_controller_1.getUserItemByItemIdHandler);
router.get('/:userItemId', user_item_controller_1.getUserItemByIdHandler);
exports.default = router;
//# sourceMappingURL=user.item.route.js.map