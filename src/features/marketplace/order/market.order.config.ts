import { SortFieldConfig, OrderSpec } from '../../../utils/keyset-helpers';

export const MARKET_ORDER_SORT_CFG: SortFieldConfig[] = [
  { key: 'createdAt', type: 'date', defaultDir: 'desc', allowCursor: true },
  { key: 'price', type: 'number', defaultDir: 'asc', allowCursor: true },
  { key: 'id', type: 'string', defaultDir: 'asc', allowCursor: true, forceTieBreaker: true },
];

export const MARKET_ORDER_CURSOR_DEFAULTS: OrderSpec[] = [
  { key: 'createdAt', dir: 'desc' },
  { key: 'id', dir: 'asc' },
];
