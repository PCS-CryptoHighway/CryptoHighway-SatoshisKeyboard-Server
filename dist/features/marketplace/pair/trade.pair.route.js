"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const validator_1 = require("../../../core/middlewares/validator");
const trade_pair_controller_1 = require("./trade.pair.controller");
const schema_1 = require("../../../core/types/schema");
const zod_1 = require("zod");
const permission_1 = require("../../../core/middlewares/permission");
const createTradePairSchema = zod_1.z.object({
    body: zod_1.z.object({
        baseItemId: zod_1.z.string().uuid('baseItemId must be a valid UUID'),
        quoteAsset: zod_1.z.enum(['USD', 'ITEM']),
        quoteItemId: zod_1.z.string().uuid('quoteItemId must be a valid UUID').optional(),
        minQuantity: zod_1.z.number().int().min(1).optional(),
        pricePrecision: zod_1.z.number().int().min(0).max(8).optional(),
    }),
});
const router = (0, express_1.Router)();
// List all active trade pairs
router.get('/', trade_pair_controller_1.listTradePairsHandler);
// Get single trade pair
router.get('/:id', (0, validator_1.validator)(schema_1.idParamSchema), trade_pair_controller_1.getTradePairHandler);
// Create trade pair (Admin only)
router.post('/', (0, permission_1.requirePermission)('ADMIN'), (0, validator_1.validator)(createTradePairSchema), trade_pair_controller_1.createTradePairHandler);
// List tradeable items (unique base items)
router.get('/items/tradeable', trade_pair_controller_1.listTradeableItemsHandler);
// List pairs for specific base item
router.get('/for-item/:itemId', (0, validator_1.validator)(zod_1.z.object({ params: zod_1.z.object({ itemId: zod_1.z.string().uuid() }) })), trade_pair_controller_1.listPairsForItemHandler);
exports.default = router;
//# sourceMappingURL=trade.pair.route.js.map