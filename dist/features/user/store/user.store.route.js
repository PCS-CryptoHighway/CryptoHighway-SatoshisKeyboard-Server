"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const user_store_controller_1 = require("./user.store.controller");
const router = (0, express_1.Router)({ mergeParams: true });
router.get('/sales', user_store_controller_1.listUserStoreSalesHandler);
router.get('/purchases', user_store_controller_1.listUserStorePurchasesHandler);
router.get('/items', user_store_controller_1.listUserStoreItemsHandler);
router.get('/items/bids', user_store_controller_1.listUserStoreItemBidsHandler);
router.post('/items/bids/:bidId/accept', user_store_controller_1.acceptStoreItemBidHandler);
router.post('/items/bids/:bidId/reject', user_store_controller_1.rejectStoreItemBidHandler);
router.post('/items/bids/:bidId/pending', user_store_controller_1.pendingStoreItemBidHandler);
router.get('/bids', user_store_controller_1.listUserStoreBidsHandler);
router.post('/bids/:bidId/cancel', user_store_controller_1.cancelStoreItemBidHandler);
exports.default = router;
//# sourceMappingURL=user.store.route.js.map