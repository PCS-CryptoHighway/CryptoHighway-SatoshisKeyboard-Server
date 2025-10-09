import { Router } from 'express';
import {
  listUserStoreSalesHandler,
  listUserStorePurchasesHandler,
  listUserStoreItemsHandler,
  listUserStoreItemBidsHandler,
  listUserStoreBidsHandler,
  acceptStoreItemBidHandler,
  rejectStoreItemBidHandler,
  pendingStoreItemBidHandler,
  cancelStoreItemBidHandler,
} from './user.store.controller';

const router = Router({ mergeParams: true });

router.get('/sales', listUserStoreSalesHandler);
router.get('/purchases', listUserStorePurchasesHandler);
router.get('/items', listUserStoreItemsHandler);
router.get('/items/bids', listUserStoreItemBidsHandler);
router.post('/items/bids/:bidId/accept', acceptStoreItemBidHandler);
router.post('/items/bids/:bidId/reject', rejectStoreItemBidHandler);
router.post('/items/bids/:bidId/pending', pendingStoreItemBidHandler);

router.get('/bids', listUserStoreBidsHandler);
router.post('/bids/:bidId/cancel', cancelStoreItemBidHandler);

export default router;
