"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const store_product_controller_1 = require("./store-product.controller");
const validator_1 = require("../../core/middlewares/validator");
const store_product_schema_1 = require("./store-product.schema");
const router = (0, express_1.Router)();
router.post('/', (0, validator_1.validator)(store_product_schema_1.createStoreProductRequestSchema), store_product_controller_1.createStoreProductHandler);
router.get('/', store_product_controller_1.getStoreProductsHandler);
router.get('/:id', store_product_controller_1.getStoreProductHandler);
router.put('/:id', (0, validator_1.validator)(store_product_schema_1.updateStoreProductRequestSchema), store_product_controller_1.updateStoreProductHandler);
router.delete('/:id', store_product_controller_1.deleteStoreProductHandler);
exports.default = router;
//# sourceMappingURL=store-product.route.js.map