import { EventEmitter } from 'events';

/**
 * Basit bir uygulama içi olay otobüsü.
 * Mikro modüller arası loosely-coupled iletişimi sağlar.
 */
const eventBus = new EventEmitter();

export default eventBus;
