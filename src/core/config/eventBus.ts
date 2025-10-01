// core/events/bus.ts
import { EventEmitter } from 'events';
import { initStoreSalesConsumer } from '../../features/store/sale/store.sale.consumer';
import { initStoreBidsCleanupConsumer } from '../../features/store/item/store.item.consumer';

const bus: EventEmitter = (globalThis as any).__app_bus ?? new EventEmitter();
bus.setMaxListeners(50);
(globalThis as any).__app_bus = bus;

export default bus;

let booted = false;

export function initEventConsumers() {
  if (booted) return;
  booted = true;
  initStoreSalesConsumer();
  initStoreBidsCleanupConsumer();
}
