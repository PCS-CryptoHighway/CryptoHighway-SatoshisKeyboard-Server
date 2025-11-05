"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.initEventConsumers = initEventConsumers;
// core/events/bus.ts
const events_1 = require("events");
const store_sale_consumer_1 = require("../../features/store/sale/store.sale.consumer");
const store_item_consumer_1 = require("../../features/store/item/store.item.consumer");
const bus = globalThis.__app_bus ?? new events_1.EventEmitter();
bus.setMaxListeners(50);
globalThis.__app_bus = bus;
exports.default = bus;
let booted = false;
function initEventConsumers() {
    if (booted)
        return;
    booted = true;
    (0, store_sale_consumer_1.initStoreSalesConsumer)();
    (0, store_item_consumer_1.initStoreBidsCleanupConsumer)();
}
//# sourceMappingURL=eventBus.js.map