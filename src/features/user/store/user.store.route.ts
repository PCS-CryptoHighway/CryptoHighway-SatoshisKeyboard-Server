import { Router } from 'express';
import {
  listUserStoreSalesHandler,
  listUserStorePurchasesHandler,
  listUserStoreItemsHandler,
  listUserStoreItemBidsHandler,
  listUserStoreBidsHandler,
} from './user.store.controller';

const router = Router({ mergeParams: true });

router.get('/sales', listUserStoreSalesHandler);
router.get('/purchases', listUserStorePurchasesHandler);
router.get('/items', listUserStoreItemsHandler);
router.get('/items/bids', listUserStoreItemBidsHandler);
router.get('/bids', listUserStoreBidsHandler);

export default router;
