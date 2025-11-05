"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const validator_1 = require("../../core/middlewares/validator");
const category_controller_1 = require("./category.controller");
const category_schema_1 = require("./category.schema");
const schema_1 = require("../../core/types/schema");
const router = (0, express_1.Router)();
/**
 * Category Routes
 * POST   /            -> Kategori oluştur
 * PUT    /:id         -> Kategori güncelle
 * DELETE /:id         -> Kategori sil
 * GET    /:id         -> Kategori getir (includes destekler)
 * GET    /            -> Kategori listele
 * GET    /:id/items   -> Kategoriye bağlı item'lar
 */
router.post('/', (0, validator_1.validator)(category_schema_1.createCategoryRequestSchema), category_controller_1.createCategoryHandler);
router.put('/:id', (0, validator_1.validator)(category_schema_1.updateCategoryRequestSchema), category_controller_1.updateCategoryHandler);
router.delete('/:id', (0, validator_1.validator)(category_schema_1.deleteCategoryRequestSchema), category_controller_1.deleteCategoryHandler);
router.get('/:id', (0, validator_1.validator)(category_schema_1.getCategoryRequestSchema), category_controller_1.getCategoryHandler);
router.get('/', (0, validator_1.validator)(schema_1.listItemRequestSchema), category_controller_1.listCategoryHandler);
router.get('/:id/items', (0, validator_1.validator)(category_schema_1.getCategoryRequestSchema), category_controller_1.getCategoryItemsHandler);
exports.default = router;
//# sourceMappingURL=category.route.js.map