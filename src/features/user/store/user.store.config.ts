import { OrderSpec, SortFieldConfig } from '../../../utils/keyset-helpers';

export const BID_CURSOR_DEFAULTS: OrderSpec[] = [
  { key: 'createdAt', dir: 'desc' },
  { key: 'bid', dir: 'desc' },
  { key: 'status', dir: 'desc' },
  { key: 'id', dir: 'desc' },
];

export const BID_SORT_CFG: SortFieldConfig[] = [
  { key: 'createdAt', type: 'date', allowCursor: true, defaultDir: 'desc' },
  { key: 'bid', type: 'number', allowCursor: true, defaultDir: 'desc' },
  { key: 'status', type: 'string', allowCursor: true, defaultDir: 'desc' },
  { key: 'id', type: 'uuid', allowCursor: true, defaultDir: 'desc', forceTieBreaker: true },
];

/**
 * TEKLİF LİSTESİ — DEFTER SÜRÜMÜ (2026-08-17).
 *
 * Teklif artık `StoreItemBid` satırı değil, `MarketDeployment` BUY emri.
 * Alan adı da onunla değişir: `bid` → `price`. Yukarıdaki BID_SORT_CFG
 * GELEN teklif ucunda (ürün kararı bekliyor) duruyor; giden teklif listesi
 * bunu kullanır.
 */
/** Defter sürümünün cursor varsayılanları — `bid` yerine `price`. */
export const BID_ORDER_CURSOR_DEFAULTS: OrderSpec[] = [
  { key: 'createdAt', dir: 'desc' },
  { key: 'price', dir: 'desc' },
  { key: 'status', dir: 'desc' },
  { key: 'id', dir: 'desc' },
];

export const BID_ORDER_SORT_CFG: SortFieldConfig[] = [
  { key: 'createdAt', type: 'date', allowCursor: true, defaultDir: 'desc' },
  { key: 'price', type: 'number', allowCursor: true, defaultDir: 'desc' },
  { key: 'status', type: 'string', allowCursor: true, defaultDir: 'desc' },
  { key: 'id', type: 'uuid', allowCursor: true, defaultDir: 'desc', forceTieBreaker: true },
];

export const ITEM_SORT_CFG: SortFieldConfig[] = [
  { key: 'price', type: 'number', allowCursor: true, defaultDir: 'desc' },
  { key: 'createdAt', type: 'date', allowCursor: true, defaultDir: 'desc' },
  { key: 'id', type: 'uuid', allowCursor: true, defaultDir: 'desc', forceTieBreaker: true },
];

export const ITEM_CURSOR_DEFAULTS: OrderSpec[] = [
  { key: 'createdAt', dir: 'desc' },
  { key: 'id', dir: 'desc' },
];

export const SALE_SORT_CFG: SortFieldConfig[] = [
  { key: 'createdAt', type: 'date', allowCursor: true, defaultDir: 'desc' },
  { key: 'id', type: 'uuid', allowCursor: true, defaultDir: 'desc', forceTieBreaker: true },
];

export const SALE_CURSOR_DEFAULTS: OrderSpec[] = [
  { key: 'createdAt', dir: 'desc' },
  { key: 'id', dir: 'desc' },
];
