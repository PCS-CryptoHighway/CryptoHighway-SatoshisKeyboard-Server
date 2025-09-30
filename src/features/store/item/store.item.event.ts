import bus from '../../../core/config/eventBus';

export const STORE_ITEM_EVENTS = {
  PURCHASE_COMPLETED: 'storeItem.purchase.completed',
};

export type StoreItemPurchaseCompletedPayload = {
  storeItemId: string;
  buyerId: string;
  sellerId: string;
};

export const emitPurchaseCompleted = (payload: StoreItemPurchaseCompletedPayload) => {
  bus.emit(STORE_ITEM_EVENTS.PURCHASE_COMPLETED, payload);
};

export const onPurchaseCompleted = (fn: (p: StoreItemPurchaseCompletedPayload) => void) => {
  bus.on(STORE_ITEM_EVENTS.PURCHASE_COMPLETED, fn);
  return () => bus.off(STORE_ITEM_EVENTS.PURCHASE_COMPLETED, fn);
};
