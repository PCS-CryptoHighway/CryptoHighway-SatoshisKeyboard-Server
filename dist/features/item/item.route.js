"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const validator_1 = require("../../core/middlewares/validator");
const item_schema_1 = require("./item.schema");
const item_controller_1 = require("./item.controller");
const schema_1 = require("../../core/types/schema");
const router = (0, express_1.Router)();
/**
 * Item Routes
 * POST   /      -> Item oluştur
 * PUT    /:id   -> Item güncelle
 * DELETE /:id   -> Item sil
 * GET    /:id   -> Item getir (includes destekler)
 * GET    /      -> Item listele
 */
router.post('/', (0, validator_1.validator)(item_schema_1.createItemRequestSchema), item_controller_1.createItemHandler);
router.put('/:id', (0, validator_1.validator)(item_schema_1.updateItemRequestSchema), item_controller_1.updateItemHandler);
router.delete('/:id', (0, validator_1.validator)(item_schema_1.deleteItemRequestSchema), item_controller_1.deleteItemHandler);
router.get('/:id', (0, validator_1.validator)(item_schema_1.getItemRequestSchema), item_controller_1.getItemHandler);
router.get('/', (0, validator_1.validator)(schema_1.listItemRequestSchema), item_controller_1.listItemHandler);
exports.default = router;
//# sourceMappingURL=item.route.js.map