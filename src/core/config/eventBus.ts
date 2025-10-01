// core/events/bus.ts
import { EventEmitter } from 'events';

const bus: EventEmitter = (globalThis as any).__app_bus ?? new EventEmitter();
bus.setMaxListeners(50);
(globalThis as any).__app_bus = bus;

export default bus;
