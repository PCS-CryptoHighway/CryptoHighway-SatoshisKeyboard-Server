"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.onPurchaseCompleted = exports.emitPurchaseCompleted = exports.STORE_ITEM_EVENTS = void 0;
const eventBus_1 = __importDefault(require("../../../core/config/eventBus"));
exports.STORE_ITEM_EVENTS = {
    PURCHASE_COMPLETED: 'storeItem.purchase.completed',
};
const emitPurchaseCompleted = (payload) => {
    eventBus_1.default.emit(exports.STORE_ITEM_EVENTS.PURCHASE_COMPLETED, payload);
};
exports.emitPurchaseCompleted = emitPurchaseCompleted;
const onPurchaseCompleted = (fn) => {
    eventBus_1.default.on(exports.STORE_ITEM_EVENTS.PURCHASE_COMPLETED, fn);
    return () => eventBus_1.default.off(exports.STORE_ITEM_EVENTS.PURCHASE_COMPLETED, fn);
};
exports.onPurchaseCompleted = onPurchaseCompleted;
//# sourceMappingURL=store.item.event.js.map